import type {
  AgendaAmendmentListDto,
  AnswerAgendaAmendmentInput,
  ProposeAgendaAmendmentInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { type CurrentUser, findPeopleWith } from '../../core/permissions/index.js';
import type { AppDeps } from '../../types.js';
import type { AgendaMotions, ChangeAgenda } from './motions.js';
import type { AgendaPublications } from './publications.js';
import type { AgendaRepository, Tx } from './repository.js';

/** Per person, so that nobody can fill the list alone. */
const MAX_WAITING = 10;

/**
 * What representatives want to change about the provisional agenda (Statutes 37.5). Accepting one
 * does not change the agenda: the team decides how, and edits the items.
 */
export class AgendaAmendments {
  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<AppDeps, 'prisma' | 'notifier'>,
    private readonly motions: AgendaMotions,
    private readonly publications: AgendaPublications,
    private readonly change: ChangeAgenda,
  ) {}

  /** Everybody who sees the agenda can read them, so that nobody has to propose the same again. */
  async list(eventId: string, actor: CurrentUser): Promise<AgendaAmendmentListDto> {
    const event = await this.requireEvent(eventId);
    const agenda = await this.repo.findAgenda(eventId);
    if (!agenda?.isPublished && !actor.permissions.has('agenda.manage')) {
      return { canPropose: false, amendments: [] };
    }
    const [rows, mayPropose, isOpen] = await Promise.all([
      this.repo.listAmendments(eventId),
      this.mayPropose(eventId, actor),
      this.publications.isAmendable(event),
    ]);
    return {
      canPropose: mayPropose && isOpen && agenda?.isPublished === true,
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
    if (!(await this.mayPropose(eventId, actor))) {
      throw forbidden('NO_RIGHT_TO_AMEND', 'You cannot propose amendments to this agenda');
    }
    const event = await this.requireEvent(eventId);
    let id = '';
    await this.change(eventId, actor, async (tx, agenda) => {
      if (!agenda.isPublished || !(await this.publications.isAmendable(event, tx))) {
        throw conflict('AMENDMENTS_CLOSED', 'Only a provisional agenda can be amended');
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
      author = amendment.userId;
      await this.repo.updateAmendment(tx, id, { status, answer, answeredAt: new Date() });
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
      if (amendment.status !== 'SUBMITTED') {
        throw conflict('AMENDMENT_ANSWERED', 'This amendment already has an answer');
      }
      await this.repo.deleteAmendment(tx, id);
    });
    return this.list(eventId, actor);
  }

  /**
   * Whoever may propose during the assembly, and also the national boards: when the provisional
   * agenda goes out, most of them did not register their delegates yet.
   */
  private async mayPropose(eventId: string, actor: CurrentUser): Promise<boolean> {
    if (actor.isBanned) return false;
    return (
      actor.permissions.has('delegations.submit') || (await this.motions.canPropose(eventId, actor))
    );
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

const pathOf = (eventId: string, id: string) => `/agenda?event=${eventId}&amendment=${id}`;
