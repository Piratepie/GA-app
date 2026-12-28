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
import type { AgendaRepository, Tx } from './repository.js';

/**
 * What representatives want to change about the provisional agenda (Statutes 37.5). Accepting one
 * does not change the agenda: the team decides how, and edits the items.
 */
export class AgendaAmendments {
  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<AppDeps, 'prisma' | 'notifier'>,
    private readonly motions: AgendaMotions,
    private readonly change: ChangeAgenda,
  ) {}

  /** Everybody who sees the agenda can read them, so that nobody has to propose the same again. */
  async list(eventId: string, actor: CurrentUser): Promise<AgendaAmendmentListDto> {
    if (!(await this.repo.findEvent(eventId))) {
      throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    const agenda = await this.repo.findAgenda(eventId);
    if (!agenda?.isPublished && !actor.permissions.has('agenda.manage')) {
      return { canPropose: false, amendments: [] };
    }
    const [rows, mayPropose, isOpen] = await Promise.all([
      this.repo.listAmendments(eventId),
      this.mayPropose(eventId, actor),
      this.isOpen(eventId),
    ]);
    return {
      canPropose: mayPropose && isOpen && agenda?.isPublished === true,
      amendments: rows.map((row) => ({
        id: row.id,
        itemTitle: row.itemTitle,
        text: row.text,
        status: row.status,
        answer: row.answer,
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
    let id = '';
    const { event } = await this.change(eventId, actor, async (tx, agenda) => {
      if (!agenda.isPublished || !(await this.isOpen(eventId, tx))) {
        throw conflict('AMENDMENTS_CLOSED', 'Only a provisional agenda can be amended');
      }
      const item = itemId ? await tx.agendaItem.findUnique({ where: { id: itemId } }) : null;
      if (itemId && item?.eventId !== eventId) {
        throw badRequest('AGENDA_ITEM_NOT_FOUND', 'This item is not on the agenda');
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
        title: event?.name ?? '',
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
    { status, answer }: AnswerAgendaAmendmentInput,
    actor: CurrentUser,
  ): Promise<AgendaAmendmentListDto> {
    let author = '';
    const { event } = await this.change(eventId, actor, async (tx) => {
      const amendment = await this.require(tx, eventId, id);
      author = amendment.userId;
      await this.repo.updateAmendment(tx, id, { status, answer, answeredAt: new Date() });
    });
    await this.deps.notifier.notify(
      {
        event: status === 'ACCEPTED' ? 'agenda.amendmentAccepted' : 'agenda.amendmentDeclined',
        target: { type: 'agendaAmendment', id },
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

  private async isOpen(eventId: string, tx?: Tx): Promise<boolean> {
    return (await this.repo.findLastPublication(eventId, tx))?.stage === 'PROVISIONAL';
  }

  private async require(tx: Tx, eventId: string, id: string) {
    const amendment = await this.repo.findAmendment(tx, eventId, id);
    if (!amendment) throw notFound('AMENDMENT_NOT_FOUND', 'This amendment does not exist');
    return amendment;
  }
}

const pathOf = (eventId: string, id: string) => `/agenda?event=${eventId}&amendment=${id}`;
