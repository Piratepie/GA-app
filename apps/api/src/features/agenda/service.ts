import type {
  AddAgendaItemInput,
  AgendaChangeItem,
  AgendaChangesDto,
  AgendaDto,
  AgendaItemContextDto,
  AgendaItemDto,
  CoverQuestionInput,
  PublishedAgendaItem,
  RejectQuestionInput,
  RequestFloorInput,
  SaveAgendaItemContextInput,
  SaveAgendaItemInput,
  SetCurrentAgendaItemInput,
  SpeakerDto,
  SpeakerRequestType,
  UpdateAgendaInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toLink } from '../../core/db/links.js';
import { toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { Agenda } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { AgendaAmendments } from './amendments.js';
import { AgendaMotions } from './motions.js';
import { AgendaPublications } from './publications.js';
import type {
  AgendaItemRow,
  AgendaRepository,
  QuestionOutcome,
  SpeakerRow,
  Tx,
} from './repository.js';

/** Per person and item, so that nobody can fill the list alone. */
const MAX_REQUESTS = 10;
/** Low numbers first. */
const PRIORITY: Record<SpeakerRequestType, number> = { PROCEDURAL: 0, RESPONSE: 1, SPEAK: 2 };

export class AgendaService {
  readonly motions: AgendaMotions;
  readonly publications: AgendaPublications;
  readonly amendments: AgendaAmendments;

  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<
      AppDeps,
      'badges' | 'prisma' | 'realtime' | 'notifier' | 'statistics'
    >,
  ) {
    this.motions = new AgendaMotions(repo, (...args) => this.change(...args));
    this.publications = new AgendaPublications(repo, deps, (...args) => this.change(...args));
    this.amendments = new AgendaAmendments(repo, deps, this.motions, this.publications, (...args) =>
      this.change(...args),
    );
  }

  async get(eventId: string | undefined, actor: CurrentUser): Promise<AgendaDto> {
    const canManage = actor.permissions.has('agenda.manage');
    const event = eventId ? await this.repo.findEvent(eventId) : await this.repo.findCurrentEvent();
    if (!event && eventId) throw this.eventNotFound();

    const agenda = event ? await this.repo.findAgenda(event.id) : null;
    const isVisible = canManage || agenda?.isPublished === true;
    const items = event && isVisible ? await this.repo.listItems(event.id) : [];
    const currentItemId = isVisible ? (agenda?.currentItemId ?? null) : null;
    const requests = currentItemId ? await this.repo.listSpeakers(currentItemId) : [];
    const speakers = requests.filter((row) => row.finishedAt === null);
    const publication = event && isVisible ? await this.repo.findLastPublication(event.id) : null;
    const now = new Date();
    return {
      event: event ? { id: event.id, name: event.name } : null,
      canManage,
      isPublished: agenda?.isPublished ?? false,
      publication: publication && {
        stage: publication.stage,
        publishedAt: iso(publication.publishedAt),
      },
      nextPublication:
        event && canManage
          ? await this.publications.next(event, agenda, publication?.stage ?? null, now)
          : null,
      isListOpen: agenda?.isListOpen ?? true,
      speakingSeconds: agenda?.speakingSeconds ?? null,
      streamUrl: isVisible ? (agenda?.streamUrl ?? null) : null,
      currentItemId,
      wasChanged: event && isVisible ? await this.repo.wasChanged(event.id) : false,
      items: items.map((item) => toItemDto(item, actor, now)),
      speaking:
        speakers.filter((row) => row.calledAt).map((row) => toSpeakerDto(row, actor))[0] ?? null,
      waiting: speakers
        .filter((row) => !row.calledAt)
        // The sort is stable, so within a type it stays first come, first served.
        .sort((a, b) => PRIORITY[a.type] - PRIORITY[b.type])
        .map((row) => toSpeakerDto(row, actor)),
      covered: requests
        .filter((row) => row.coveredBy !== null)
        .map((row) => toSpeakerDto(row, actor)),
      // "In bad faith" next to a name is not for the whole assembly.
      rejected: requests
        .filter((row) => row.rejectionReason !== null && (canManage || row.userId === actor.id))
        .map((row) => toSpeakerDto(row, actor)),
      canPropose: event ? await this.motions.canPropose(event.id, actor) : false,
      motions: await this.motions.list(event?.id ?? null, currentItemId, actor),
      now: now.toISOString(),
    };
  }

  /** For somebody who opens the agenda, and not for the answer to a change. */
  async read(eventId: string | undefined, actor: CurrentUser): Promise<AgendaDto> {
    const agenda = await this.get(eventId, actor);
    if (agenda.event && agenda.isPublished) {
      await this.deps.statistics.recordRead('AGENDA', null, actor);
    }
    return agenda;
  }

  /** What the team sent out, and each earlier agenda next to the one that followed it. */
  async listChanges(eventId: string, actor: CurrentUser): Promise<AgendaChangesDto> {
    if (!(await this.repo.findEvent(eventId))) throw this.eventNotFound();
    const isVisible =
      actor.permissions.has('agenda.manage') ||
      (await this.repo.findAgenda(eventId))?.isPublished === true;
    if (!isVisible) return { publications: [], now: [], changes: [] };
    const [publications, rows, now] = await Promise.all([
      this.repo.listPublications(eventId),
      this.repo.listChanges(eventId),
      this.repo.listPublishedItems(eventId),
    ]);
    const before = rows.map((row) => row.itemsBefore as unknown as AgendaChangeItem[]);
    return {
      publications: publications.map(({ id, stage, publishedAt, items }) => ({
        id,
        stage,
        publishedAt: iso(publishedAt),
        items: items as unknown as PublishedAgendaItem[],
      })),
      now,
      changes: rows.map((row, index) => ({
        id: row.id,
        reason: row.reason ?? '',
        adoptedAt: iso(row.adoptedAt) ?? '',
        before: before[index] ?? [],
        after: before[index - 1] ?? now.map(toChangeItem),
      })),
    };
  }

  // --- Items -----------------------------------------------------------------------------------

  async addItem(
    eventId: string,
    input: AddAgendaItemInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    await this.assertLinksExist(input);
    return this.change(eventId, actor, (tx) => this.repo.addItem(tx, eventId, input));
  }

  async updateItem(
    itemId: string,
    input: SaveAgendaItemInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    await this.assertLinksExist(input);
    const eventId = await this.requireItemEvent(itemId);
    return this.change(eventId, actor, (tx) => this.repo.updateItem(tx, itemId, input));
  }

  async getContext(itemId: string, actor: CurrentUser): Promise<AgendaItemContextDto> {
    return { content: (await this.requireVisibleItem(itemId, actor)).context };
  }

  async updateContext(
    itemId: string,
    { content, previous }: SaveAgendaItemContextInput,
    actor: CurrentUser,
  ): Promise<AgendaItemContextDto> {
    const item = await this.requireVisibleItem(itemId, actor);
    if (!canEditContext(item, actor)) {
      throw forbidden('FORBIDDEN', 'Only the chair and whoever made the proposal can change this');
    }
    const context = sanitizeRichText(content);
    await this.change(item.eventId, actor, async (tx) => {
      if (!(await this.repo.updateContext(tx, itemId, context, previous))) {
        throw conflict('CONTEXT_CHANGED', 'Somebody else changed this text in the meantime');
      }
    });
    return { content: context };
  }

  async deleteItem(itemId: string, actor: CurrentUser): Promise<AgendaDto> {
    const eventId = await this.requireItemEvent(itemId);
    return this.change(eventId, actor, (tx) => this.repo.deleteItem(tx, itemId));
  }

  order(eventId: string, itemIds: readonly string[], actor: CurrentUser): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx) => {
      const existing = await this.repo.itemIds(tx, eventId);
      if ([...existing].sort().join() !== [...itemIds].sort().join()) {
        throw conflict('AGENDA_CHANGED', 'Somebody else changed the agenda in the meantime');
      }
      await this.repo.orderItems(tx, itemIds);
    });
  }

  // --- Leading the plenary ---------------------------------------------------------------------

  update(eventId: string, input: UpdateAgendaInput, actor: CurrentUser): Promise<AgendaDto> {
    return this.change(eventId, actor, (tx) => this.repo.updateAgenda(tx, eventId, input));
  }

  /** Every item has its own speakers' list, which starts open. */
  setCurrent(
    eventId: string,
    { itemId, completePrevious }: SetCurrentAgendaItemInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx, agenda) => {
      if (itemId && !(await this.repo.itemIds(tx, eventId)).includes(itemId)) {
        throw this.itemNotFound();
      }
      const now = new Date();
      const previous = agenda.currentItemId;
      if (previous === itemId) return;
      if (previous) {
        await this.repo.finishSpeaking(tx, previous, now);
        if (completePrevious) await this.repo.finishItem(tx, previous, now);
      }
      if (itemId) await this.repo.startItem(tx, itemId, now);
      await this.repo.updateAgenda(tx, eventId, { currentItemId: itemId, isListOpen: true });
    });
  }

  // --- Speakers' list --------------------------------------------------------------------------

  requestFloor(eventId: string, input: RequestFloorInput, actor: CurrentUser): Promise<AgendaDto> {
    const canManage = actor.permissions.has('agenda.manage');
    if (input.name && !canManage) {
      throw forbidden('FORBIDDEN', 'Only the chair can add somebody else');
    }
    return this.change(eventId, actor, async (tx, agenda) => {
      const itemId = this.requireCurrentItem(agenda, canManage);
      const { type, kind, title, context } = input;
      // The chair can move on while somebody writes. Their question is not about the new item.
      if (input.itemId && input.itemId !== itemId) {
        throw conflict('ITEM_FINISHED', 'The assembly has moved on to another item');
      }
      const request = { itemId, type, kind, title, context };
      // A closed list takes no new speakers, but somebody who is named may always respond.
      if (!agenda.isListOpen && type === 'SPEAK' && !canManage) {
        throw conflict('SPEAKERS_LIST_CLOSED', "The speakers' list is closed");
      }
      if (input.name) {
        await this.repo.addSpeaker(tx, { ...request, guestName: input.name });
        return;
      }
      // One request per question. The same one again is a second tap, and so is a second response.
      const own = await this.repo.listOwn(tx, itemId, actor.id);
      const isSame = own.some(
        (other) =>
          other.coveredBy === null &&
          other.type === type &&
          (type === 'RESPONSE' || other.title === title),
      );
      if (isSame) throw conflict('ALREADY_WAITING', "This is already on the speakers' list");
      const requests = own.filter((other) => other.type === 'SPEAK');
      if (type === 'SPEAK' && requests.length >= MAX_REQUESTS) {
        throw conflict('TOO_MANY_REQUESTS_WAITING', 'You have too many requests waiting');
      }
      await this.repo.addSpeaker(tx, { ...request, userId: actor.id });
    });
  }

  removeSpeaker(eventId: string, requestId: string, actor: CurrentUser): Promise<AgendaDto> {
    const canManage = actor.permissions.has('agenda.manage');
    return this.change(eventId, actor, async (tx, agenda) => {
      const request = await this.requireWaiting(tx, agenda, requestId, canManage);
      if (request.userId !== actor.id && !canManage) {
        throw forbidden('FORBIDDEN', 'You can only take back your own request');
      }
      if (request.userId !== actor.id && request.kind === 'QUESTION') {
        throw conflict('REASON_NEEDED', 'Reject the question and say why, or mark it as covered');
      }
      await this.repo.removeSpeaker(tx, requestId);
    });
  }

  coverQuestion(
    eventId: string,
    requestId: string,
    { coveredBy }: CoverQuestionInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    return this.settleQuestion(eventId, requestId, { coveredBy, rejectionReason: null }, actor);
  }

  rejectQuestion(
    eventId: string,
    requestId: string,
    { reason }: RejectQuestionInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    const outcome = { coveredBy: null, rejectionReason: reason };
    return this.settleQuestion(eventId, requestId, outcome, actor);
  }

  async giveFloor(eventId: string, requestId: string, actor: CurrentUser): Promise<AgendaDto> {
    let speakerId: string | null = null;
    const agenda = await this.change(eventId, actor, async (tx, locked) => {
      const { itemId, userId } = await this.requireWaiting(tx, locked, requestId, true);
      const now = new Date();
      await this.repo.finishSpeaking(tx, itemId, now);
      await this.repo.giveFloor(tx, requestId, now);
      speakerId = userId;
    });
    if (speakerId) {
      await this.deps.badges.awardIfEligible(speakerId, 'FIRST_SPEECH', 'MIC_CATCHER');
    }
    await this.notifySpeakers(eventId, agenda, actor);
    return agenda;
  }

  endSpeech(eventId: string, actor: CurrentUser): Promise<AgendaDto> {
    return this.change(eventId, actor, (tx, agenda) =>
      this.repo.finishSpeaking(tx, this.requireCurrentItem(agenda, true), new Date()),
    );
  }

  // --- Helpers ---------------------------------------------------------------------------------

  /** Takes a question off the list without giving it the floor. */
  private async settleQuestion(
    eventId: string,
    requestId: string,
    outcome: QuestionOutcome,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    const canManage = actor.permissions.has('agenda.manage');
    const isRejected = outcome.rejectionReason !== null;
    let askers: string[] = [];
    let title = '';
    const agenda = await this.change(eventId, actor, async (tx, locked) => {
      // Everybody sees a covered question, so the chair can still reject one in bad faith.
      const question = await this.requireWaiting(tx, locked, requestId, canManage, isRejected);
      if (question.userId !== actor.id && !canManage) {
        throw forbidden('FORBIDDEN', 'Only the chair and whoever asked it can do this');
      }
      if (question.kind !== 'QUESTION') throw conflict('NOT_A_QUESTION', 'This is not a question');
      await this.repo.settleQuestion(tx, requestId, outcome, new Date());
      askers = question.userId ? [question.userId] : [];
      title = question.title;
    });
    await this.deps.notifier.notify(
      {
        event: isRejected ? 'speaking.rejected' : 'speaking.covered',
        target: { type: 'speakerRequest', id: requestId },
        // With the name or the reason, because the page shows it only until the next item starts.
        title: `${title} (${outcome.rejectionReason ?? outcome.coveredBy})`,
        path: `/now?event=${eventId}`,
        actorId: actor.id,
      },
      askers,
    );
    return agenda;
  }

  private async notifySpeakers(
    eventId: string,
    { items, currentItemId, speaking, waiting }: AgendaDto,
    actor: CurrentUser,
  ): Promise<void> {
    const item = items.find((entry) => entry.id === currentItemId);
    if (!item) return;
    const news = {
      target: { type: 'agendaItem' as const, id: item.id },
      title: item.title,
      path: `/now?event=${eventId}`,
      actorId: actor.id,
    };
    const next = waiting[0]?.user;
    if (speaking?.user) {
      await this.deps.notifier.notify({ ...news, event: 'speaking.floor' }, [speaking.user.id]);
    }
    // Whoever speaks now and asked for more than one turn does not need two messages at once.
    if (next && next.id !== speaking?.user?.id) {
      await this.deps.notifier.notify({ ...news, event: 'speaking.next' }, [next.id]);
    }
  }

  private async change(
    eventId: string,
    actor: CurrentUser,
    fn: (tx: Tx, agenda: Agenda) => Promise<unknown>,
  ): Promise<AgendaDto> {
    if (!(await this.repo.findEvent(eventId))) throw this.eventNotFound();
    await this.repo.withLockedAgenda(eventId, fn);
    this.deps.realtime.publish(realtimeChannels.agenda(eventId), 'agenda.updated', { eventId });
    return this.get(eventId, actor);
  }

  private requireCurrentItem(agenda: Agenda, canManage: boolean): string {
    if (!agenda.currentItemId || (!agenda.isPublished && !canManage)) {
      throw conflict('NO_CURRENT_ITEM', 'No item of the agenda is being discussed now');
    }
    return agenda.currentItemId;
  }

  private async requireWaiting(
    tx: Tx,
    agenda: Agenda,
    requestId: string,
    canManage: boolean,
    orCovered = false,
  ) {
    const itemId = this.requireCurrentItem(agenda, canManage);
    const request = await this.repo.findWaiting(tx, itemId, requestId, orCovered);
    if (!request) {
      throw notFound('SPEAKER_NOT_FOUND', 'This person is not waiting for the floor any more');
    }
    return request;
  }

  /** Members only see the items of a published agenda. */
  private async requireVisibleItem(itemId: string, actor: CurrentUser): Promise<AgendaItemRow> {
    const item = await this.repo.findItem(itemId);
    const isVisible =
      item &&
      (actor.permissions.has('agenda.manage') ||
        (await this.repo.findAgenda(item.eventId))?.isPublished);
    if (!isVisible) throw this.itemNotFound();
    return item;
  }

  private async requireItemEvent(itemId: string): Promise<string> {
    const eventId = await this.repo.findItemEvent(itemId);
    if (!eventId) throw this.itemNotFound();
    return eventId;
  }

  private async assertLinksExist(input: SaveAgendaItemInput): Promise<void> {
    if (!(await this.repo.linksExist(input))) {
      throw badRequest('LINK_NOT_FOUND', 'What is linked does not exist any more');
    }
  }

  private eventNotFound() {
    return notFound('EVENT_NOT_FOUND', 'Event not found');
  }

  private itemNotFound() {
    return notFound('AGENDA_ITEM_NOT_FOUND', 'Agenda item not found');
  }
}

const toChangeItem = ({ id, title, startsAt, minutes }: PublishedAgendaItem): AgendaChangeItem => ({
  id,
  title,
  startsAt,
  minutes,
});

function toProposalLink(
  proposal: AgendaItemRow['proposal'],
  actor: CurrentUser,
): AgendaItemDto['proposal'] {
  if (!proposal) return null;
  const isVisible = proposal.status === 'PUBLISHED' || actor.permissions.has('proposals.manage');
  return { id: proposal.id, name: isVisible ? proposal.title : null };
}

/** The chair, and until the decision also whoever submitted the proposal that the item is about. */
function canEditContext(item: AgendaItemRow, actor: CurrentUser): boolean {
  if (actor.permissions.has('agenda.manage')) return true;
  const { proposal } = item;
  return (
    proposal?.submittedById === actor.id &&
    proposal.status === 'PUBLISHED' &&
    proposal.outcome === null &&
    !actor.isBanned
  );
}

function toItemDto(item: AgendaItemRow, actor: CurrentUser, now: Date): AgendaItemDto {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    hasContext: item.context !== '',
    canEditContext: canEditContext(item, actor),
    startsAt: iso(item.startsAt),
    minutes: item.minutes,
    startedAt: iso(item.startedAt),
    doneAt: iso(item.doneAt),
    isDone: item.doneAt !== null,
    proposal: toProposalLink(item.proposal, actor),
    topic: toLink(item.topic, actor.permissions.has('topics.manage'), now),
    votingSession: toLink(item.votingSession, actor.permissions.has('voting.view'), now),
  };
}

function toSpeakerDto(row: SpeakerRow, actor: CurrentUser): SpeakerDto {
  const user = row.user ? toUserSummary(row.user) : null;
  return {
    id: row.id,
    type: row.type,
    user,
    name: user?.name ?? row.guestName ?? '',
    kind: row.kind,
    title: row.title,
    context: row.context,
    isOwn: row.userId === actor.id,
    calledAt: iso(row.calledAt),
    coveredBy: row.coveredBy,
    rejectionReason: row.rejectionReason,
  };
}
