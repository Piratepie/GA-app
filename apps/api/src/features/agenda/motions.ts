import {
  type AgendaDto,
  findMajority,
  type GaRules,
  type Majority,
  type MotionDto,
  type MotionStatus,
  type ProposeMotionInput,
  parseGaRules,
  parseMajorities,
  type UpdateMotionInput,
} from '@ga-app/shared';
import { toLink } from '../../core/db/links.js';
import { toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { Agenda } from '../../generated/prisma/client.js';
import type { AgendaRepository, MotionRow, Tx } from './repository.js';

export type ChangeAgenda = (
  eventId: string,
  actor: CurrentUser,
  fn: (tx: Tx, agenda: Agenda) => Promise<unknown>,
) => Promise<AgendaDto>;

const BEING_HEARD: readonly MotionStatus[] = ['OPEN', 'VOTING'];
const ACTIVE: readonly MotionStatus[] = ['WAITING', ...BEING_HEARD];

/** Procedural proposals (Statutes 38.6, 38.11 and 38.12), also called points of order. */
export class AgendaMotions {
  constructor(
    private readonly repo: AgendaRepository,
    private readonly change: ChangeAgenda,
  ) {}

  async list(
    eventId: string | null,
    currentItemId: string | null,
    actor: CurrentUser,
  ): Promise<AgendaDto['motions']> {
    if (!eventId || !currentItemId) return { open: null, waiting: [], handled: [] };
    const [rows, stored] = await Promise.all([
      this.repo.listMotions(eventId, currentItemId),
      this.repo.storedRules(),
    ]);
    const rules = parseGaRules(stored?.gaRules);
    const majorities = parseMajorities(stored?.majorities);
    const motions = rows
      .filter((row) => isVisible(row, actor))
      .map((row) => toMotionDto(row, actor, rules, majorities));
    return {
      open: motions.find((motion) => BEING_HEARD.includes(motion.status)) ?? null,
      waiting: motions.filter((motion) => motion.status === 'WAITING'),
      handled: motions.filter((motion) => !ACTIVE.includes(motion.status)).reverse(),
    };
  }

  /** The delegates of this event, and whoever has the permission (Statutes 34.4). */
  async canPropose(eventId: string, actor: CurrentUser): Promise<boolean> {
    if (actor.permissions.has('agenda.propose')) return true;
    return !actor.isBanned && (await this.repo.isConfirmedDelegate(eventId, actor.id));
  }

  async propose(
    eventId: string,
    input: ProposeMotionInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    await this.assertMayPropose(eventId, actor);
    const canManage = actor.permissions.has('agenda.manage');
    if (input.name && !canManage) {
      throw forbidden('FORBIDDEN', 'Only the chair can enter a proposal of somebody else');
    }
    return this.change(eventId, actor, async (tx, agenda) => {
      if (!agenda.currentItemId || (!agenda.isPublished && !canManage)) {
        throw conflict('NO_CURRENT_ITEM', 'No item of the agenda is being discussed now');
      }
      if (input.kind === 'CLOSE_LIST' && !agenda.isListOpen) {
        throw conflict('SPEAKERS_LIST_CLOSED', "The speakers' list is closed");
      }
      const author = input.name ? { guestName: input.name } : { userId: actor.id };
      if (
        !input.name &&
        (await this.repo.hasMotion(tx, { eventId, userId: actor.id, status: 'WAITING' }))
      ) {
        throw conflict('MOTION_ALREADY_WAITING', 'You already have a proposal that is waiting');
      }
      await this.repo.addMotion(tx, {
        eventId,
        itemId: agenda.currentItemId,
        kind: input.kind,
        text: input.text,
        ...author,
      });
    });
  }

  withdraw(eventId: string, id: string, actor: CurrentUser): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx, agenda) => {
      const motion = await this.requireMotion(tx, eventId, id, actor);
      if (motion.userId !== actor.id) {
        throw forbidden('FORBIDDEN', 'You can only withdraw your own proposal');
      }
      if (motion.status !== 'WAITING' && motion.status !== 'OPEN') throw motionChanged();
      await this.close(tx, agenda, motion, 'WITHDRAWN');
    });
  }

  async object(
    eventId: string,
    id: string,
    isObjecting: boolean,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    await this.assertMayPropose(eventId, actor);
    return this.change(eventId, actor, async (tx) => {
      const motion = await this.requireMotion(tx, eventId, id, actor);
      if (motion.status !== 'OPEN') throw motionChanged();
      if (motion.userId === actor.id) {
        throw conflict('OWN_MOTION', 'Withdraw your proposal instead of objecting to it');
      }
      await (isObjecting
        ? this.repo.addObjection(tx, id, actor.id)
        : this.repo.removeObjection(tx, id, actor.id));
    });
  }

  /** The chair takes it up, puts it to a vote, or records what became of it. */
  update(
    eventId: string,
    id: string,
    { status, votingSessionId }: UpdateMotionInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx, agenda) => {
      const motion = await this.requireMotion(tx, eventId, id, actor);
      if (!ACTIVE.includes(motion.status)) throw motionChanged();
      switch (status) {
        case 'OPEN':
          return this.open(tx, agenda, motion);
        case 'VOTING':
          if (motion.status === 'WAITING') throw motionChanged();
          if (votingSessionId) {
            const session = await tx.votingSession.findUnique({
              where: { id: votingSessionId },
              select: { type: true },
            });
            if (!session) {
              throw badRequest('LINK_NOT_FOUND', 'The linked vote does not exist any more');
            }
            // Statutes 38.6: a vote about a person is secret, and a vote on having a secret vote is public
            if (motion.kind === 'EXCLUDE' && session.type !== 'FORM_SECRET') {
              throw badRequest(
                'WRONG_SESSION_TYPE',
                'A vote on excluding a person must be a secret vote',
              );
            }
            if (motion.kind === 'SECRET_VOTE' && session.type === 'FORM_SECRET') {
              throw badRequest(
                'WRONG_SESSION_TYPE',
                'A procedural vote on holding a secret vote must be public',
              );
            }
          }
          return this.repo.updateMotion(tx, id, {
            status,
            ...(votingSessionId ? { votingSessionId } : {}),
          });
        case 'ADOPTED':
        case 'REJECTED':
          if (motion.status === 'WAITING') throw motionChanged();
          if (motion.status === 'OPEN' && (status === 'REJECTED' || needsVote(motion))) {
            throw conflict('MOTION_NEEDS_VOTE', 'This proposal has to be put to a vote first');
          }
          return this.close(tx, agenda, motion, status);
        case 'DISMISSED':
          return this.close(tx, agenda, motion, status);
      }
    });
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async assertMayPropose(eventId: string, actor: CurrentUser): Promise<void> {
    if (!(await this.canPropose(eventId, actor))) {
      throw forbidden('NO_RIGHT_TO_PROPOSE', 'You do not have the right to propose at this event');
    }
  }

  private async open(tx: Tx, agenda: Agenda, motion: MotionRow): Promise<void> {
    if (motion.status !== 'WAITING') throw motionChanged();
    if (!agenda.currentItemId) {
      throw conflict('NO_CURRENT_ITEM', 'No item of the agenda is being discussed now');
    }
    const { eventId } = agenda;
    if (await this.repo.hasMotion(tx, { eventId, status: { in: [...BEING_HEARD] } })) {
      throw conflict('OTHER_MOTION_OPEN', 'Finish the other procedural proposal first');
    }
    await this.repo.updateMotion(tx, motion.id, {
      status: 'OPEN',
      openedAt: new Date(),
      itemId: agenda.currentItemId,
    });
    if (motion.kind === 'CHANGE_AGENDA') await this.repo.keepAgendaBefore(tx, motion);
  }

  private async close(
    tx: Tx,
    agenda: Agenda,
    motion: MotionRow,
    status: MotionStatus,
  ): Promise<void> {
    const now = new Date();
    await this.repo.updateMotion(tx, motion.id, { status, closedAt: now });
    if (motion.kind === 'CHANGE_AGENDA') {
      await (status === 'ADOPTED'
        ? this.repo.adoptAgendaChange(tx, motion, now)
        : this.repo.dropAgendaChange(tx, motion.id));
    }
    if (motion.openedAt && agenda.currentItemId) {
      await this.repo.resumeSpeaking(tx, agenda.currentItemId, motion.openedAt, now);
    }
    // Only the list it was about. The next item starts with a new one.
    if (
      status === 'ADOPTED' &&
      motion.kind === 'CLOSE_LIST' &&
      motion.itemId === agenda.currentItemId
    ) {
      await this.repo.updateAgenda(tx, agenda.eventId, { isListOpen: false });
    }
  }

  /** What somebody may not see does not exist for them. */
  private async requireMotion(
    tx: Tx,
    eventId: string,
    id: string,
    actor: CurrentUser,
  ): Promise<MotionRow> {
    const motion = await this.repo.findMotion(tx, eventId, id);
    if (!motion || !isVisible(motion, actor)) {
      throw notFound('MOTION_NOT_FOUND', 'This procedural proposal does not exist');
    }
    return motion;
  }
}

const motionChanged = () =>
  conflict('MOTION_CHANGED', 'The procedural proposal has moved on in the meantime');

/** Statutes 34.5: excluding somebody always takes a vote. 38.6 and 38.12: others with an objection. */
const needsVote = (row: MotionRow): boolean => row.kind === 'EXCLUDE' || row.objections.length > 0;

/**
 * A proposal to exclude somebody names a person. Only the chair and whoever made it see it, except
 * while the assembly deals with it.
 */
const isVisible = (row: MotionRow, actor: CurrentUser): boolean =>
  row.kind !== 'EXCLUDE' ||
  row.userId === actor.id ||
  BEING_HEARD.includes(row.status) ||
  actor.permissions.has('agenda.manage');

function toMotionDto(
  row: MotionRow,
  actor: CurrentUser,
  rules: GaRules,
  majorities: readonly Majority[],
): MotionDto {
  const canManage = actor.permissions.has('agenda.manage');
  const isOwn = row.userId === actor.id;
  const showsAuthor = row.kind !== 'EXCLUDE' || isOwn || canManage;
  const user = showsAuthor && row.user ? toUserSummary(row.user) : null;
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    text: row.text,
    user,
    name: showsAuthor ? (user?.name ?? row.guestName) : null,
    isOwn,
    objectionCount: row.objections.length,
    hasObjected: row.objections.some((objection) => objection.userId === actor.id),
    objectors: canManage
      ? row.objections.map((objection) => toUserSummary(objection.user).name)
      : [],
    needsVote: needsVote(row),
    majority: findMajority(
      majorities,
      row.kind === 'EXCLUDE' ? rules.exclusionMajority : rules.proceduralMajority,
    ),
    votingSession: toLink(row.votingSession, actor.permissions.has('voting.view'), new Date()),
  };
}
