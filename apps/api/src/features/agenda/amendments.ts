import type {
  AgendaAmendmentListDto,
  AnswerAgendaAmendmentInput,
  ProposeAgendaAmendmentInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toUserSummary } from '../../core/db/users.js';
import { mayAskProcedural } from '../../core/delegations.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { isModuleEnabled } from '../../core/modules/registry.js';
import { type CurrentUser, findPeopleWith } from '../../core/permissions/index.js';
import type { AppDeps } from '../../types.js';
import type { ChangeAgenda } from './publications.js';
import type { AgendaRepository, Tx } from './repository.js';

/** Per person, so that nobody can fill the list alone. */
const MAX_WAITING = 10;

/**
 * Procedural questions on the agenda: to change it, or about one item. They are always possible while
 * people can see the agenda. Before the assembly the team decides about the agenda (Statutes 37.5),
 * and from then on the assembly does (38.11), and the team fills in what came out. Accepting one does
 * not change the agenda: the team edits the items.
 */
export class AgendaAmendments {
  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<AppDeps, 'prisma' | 'notifier'>,
    private readonly change: ChangeAgenda,
  ) {}

  /** Everybody who sees the agenda can read them, so that nobody has to ask the same again. */
  async list(eventId: string, actor: CurrentUser): Promise<AgendaAmendmentListDto> {
    const event = await this.requireEvent(eventId);
    const agenda = await this.repo.findAgenda(eventId);
    const canManage = actor.permissions.has('agenda.manage');
    if (!agenda?.isPublished && !canManage) {
      return { canPropose: false, askInTopicIds: [], fromTopics: [], amendments: [] };
    }
    const hasTopics = await isModuleEnabled(this.deps.prisma, 'topics');
    const mayAsk = await mayAskProcedural(this.deps.prisma, eventId, actor);
    const [all, mayPropose, fromTopics, openTopicIds] = await Promise.all([
      this.repo.listAmendments(eventId),
      mayAsk || this.mayAskAsBoard(eventId, actor),
      hasTopics ? this.repo.listProceduralPosts(eventId) : [],
      hasTopics ? this.repo.listOpenTopicIds(eventId) : [],
    ]);
    const canPropose = mayPropose && !event.archivedAt && agenda?.isPublished === true;
    const rows = all.filter(
      ({ status, userId }) => status !== 'WITHDRAWN' || canManage || userId === actor.id,
    );
    return {
      canPropose,
      askInTopicIds: canPropose && mayAsk ? openTopicIds : [],
      fromTopics: fromTopics.map((post) => ({
        id: post.id,
        topic: post.topic,
        summary: post.summary ?? '',
        text: post.text,
        user: toUserSummary(post.author),
        isOwn: post.authorUserId === actor.id,
        isDiscussed: post.discussedAt !== null,
        completedAt: iso(post.completedAt),
        numOfAnswers: post._count.answers,
        createdAt: iso(post.createdAt),
      })),
      amendments: rows.map((row) => ({
        id: row.id,
        itemTitle: row.itemTitle,
        text: row.text,
        status: row.status,
        answer: row.answer,
        answeredAt: iso(row.answeredAt),
        user: toUserSummary(row.user),
        isOwn: row.userId === actor.id,
        createdAt: iso(row.createdAt),
      })),
    };
  }

  async propose(
    eventId: string,
    { itemId, text }: ProposeAgendaAmendmentInput,
    actor: CurrentUser,
  ): Promise<AgendaAmendmentListDto> {
    const event = await this.requireEvent(eventId);
    if (!(await this.mayPropose(eventId, actor))) {
      throw forbidden('NO_RIGHT_TO_AMEND', 'You cannot ask procedural questions at this event');
    }
    let id = '';
    await this.change(eventId, actor, async (tx, agenda) => {
      if (!agenda.isPublished || event.archivedAt) {
        throw conflict('AMENDMENTS_CLOSED', 'This agenda is hidden, or its event is archived');
      }
      const item = itemId ? await tx.agendaItem.findUnique({ where: { id: itemId } }) : null;
      if (itemId && item?.eventId !== eventId) {
        throw badRequest('AGENDA_ITEM_NOT_FOUND', 'This item is not on the agenda');
      }
      const waiting = await this.repo.listWaitingAmendments(tx, eventId, actor.id);
      // Such as a second tap after the answer of the server got lost
      if (waiting.some((other) => other.text === text && other.itemId === itemId)) {
        throw conflict('AMENDMENT_ALREADY_SENT', 'You already sent this amendment');
      }
      if (waiting.length >= MAX_WAITING) {
        throw conflict('TOO_MANY_AMENDMENTS', `You already have ${MAX_WAITING} that wait`);
      }
      ({ id } = await this.repo.addAmendment(tx, {
        eventId,
        itemId,
        itemTitle: item?.title ?? null,
        userId: actor.id,
        text,
      }));
    });
    await this.deps.notifier.notify(
      {
        event: 'agenda.amended',
        target: { type: 'agenda', id: eventId },
        title: event.name,
        path: pathOf(eventId, id),
        actorId: actor.id,
      },
      await findPeopleWith(this.deps.prisma, ['agenda.manage']),
    );
    return this.list(eventId, actor);
  }

  /** The team can also change its answer, for example to correct the reason. */
  async answer(
    eventId: string,
    id: string,
    { status, answer, previousAnsweredAt }: AnswerAgendaAmendmentInput,
    actor: CurrentUser,
  ): Promise<AgendaAmendmentListDto> {
    let author = '';
    const { event } = await this.change(eventId, actor, async (tx) => {
      const amendment = await this.require(tx, eventId, id);
      if (iso(amendment.answeredAt) !== previousAnsweredAt) {
        throw conflict('AMENDMENT_CHANGED', 'Somebody else answered this amendment');
      }
      if (amendment.status === 'WITHDRAWN') throw withdrawn();
      author = amendment.userId;
      const now = new Date();
      await this.repo.updateAmendment(tx, id, { status, answer, answeredAt: now });
      // What the assembly changes is on record. Before that the agenda is still the work of the team.
      if (status === 'DECLINED') await this.repo.dropAgendaChange(tx, id);
      else if (isToChangeAgenda(amendment) && (await this.repo.hasStarted(eventId, tx))) {
        await this.repo.keepAgendaBefore(tx, amendment, now);
      }
    });
    const target = { type: 'agendaAmendment', id } as const;
    // Otherwise the author can read "accepted" and "declined" about the same amendment.
    await this.deps.notifier.forget(target);
    await this.deps.notifier.notify(
      {
        event: status === 'ACCEPTED' ? 'agenda.amendmentAccepted' : 'agenda.amendmentDeclined',
        target,
        title: event?.name ?? '',
        path: pathOf(eventId, id),
        actorId: actor.id,
      },
      [author],
    );
    return this.list(eventId, actor);
  }

  async withdraw(eventId: string, id: string, actor: CurrentUser): Promise<AgendaAmendmentListDto> {
    await this.change(eventId, actor, async (tx) => {
      const amendment = await this.require(tx, eventId, id);
      if (amendment.userId !== actor.id) {
        throw forbidden('FORBIDDEN', 'You can only withdraw your own amendment');
      }
      if (amendment.status === 'WITHDRAWN') throw withdrawn();
      if (amendment.status !== 'SUBMITTED') {
        throw conflict('AMENDMENT_ANSWERED', 'This amendment already has an answer');
      }
      await this.repo.updateAmendment(tx, id, { status: 'WITHDRAWN' });
    });
    return this.list(eventId, actor);
  }

  /**
   * Whoever may ask procedural questions, and before the assembly also the national boards: when the
   * provisional agenda goes out, most of them did not register their delegates yet.
   */
  private async mayPropose(eventId: string, actor: CurrentUser): Promise<boolean> {
    return (
      (await mayAskProcedural(this.deps.prisma, eventId, actor)) ||
      (await this.mayAskAsBoard(eventId, actor))
    );
  }

  private async mayAskAsBoard(eventId: string, actor: CurrentUser): Promise<boolean> {
    if (actor.isBanned || !actor.permissions.has('delegations.submit')) return false;
    return !(await this.repo.hasStarted(eventId));
  }

  private async requireEvent(eventId: string) {
    const event = await this.repo.findEvent(eventId);
    if (!event) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    return event;
  }

  private async require(tx: Tx, eventId: string, id: string) {
    const amendment = await this.repo.findAmendment(tx, eventId, id);
    if (!amendment) throw notFound('AMENDMENT_NOT_FOUND', 'This amendment does not exist');
    return amendment;
  }
}

/** The title stays when the item goes, so without one it was never about an item. */
const isToChangeAgenda = ({ itemTitle }: { itemTitle: string | null }) => itemTitle === null;

const withdrawn = () => conflict('AMENDMENT_WITHDRAWN', 'Its author took this back');

const pathOf = (eventId: string, id: string) => `/agenda?event=${eventId}&amendment=${id}`;
