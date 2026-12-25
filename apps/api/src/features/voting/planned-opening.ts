import {
  MIN_SESSION_DURATION_MINUTES,
  type PlanVotingInput,
  type VotingSessionDto,
} from '@ga-app/shared';
import { AppError, badRequest, conflict } from '../../core/errors.js';
import { planJob } from '../../core/jobs/plan.js';
import type { VotingSession } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { VotingRepository } from './repository.js';
import { type Actor, assertFormSession, VotingSessionsService } from './service.js';

export const OPEN_PLANNED_VOTES_JOB = 'voting-open-planned';

const NO_PLAN = { willStartAt: null, willEndAt: null, willSendEmail: false };
type VotingPlan = Pick<VotingSession, keyof typeof NO_PLAN>;

/** The job runs every minute. A vote that is planned for the shortest time still has to open. */
const JOB_DELAY_MS = 90_000;

/**
 * Votes that open and close by themselves. The plan is kept apart from `startsAt` and `endsAt`,
 * because starting also fixes the ballots, the voters, the majority rules and the quorum.
 */
export class PlannedVotes {
  constructor(
    private readonly repo: VotingRepository,
    private readonly sessions: VotingSessionsService,
    private readonly deps: Pick<
      AppDeps,
      'prisma' | 'jobs' | 'logger' | 'notifier' | 'activity' | 'realtime'
    >,
  ) {}

  async plan(id: string, input: PlanVotingInput, actor: Actor): Promise<VotingSessionDto> {
    const willStartAt = new Date(input.startsAt);
    const willEndAt = new Date(input.endsAt);
    if (willStartAt <= new Date()) {
      throw badRequest('OPENING_IN_PAST', 'Choose a moment in the future to open the vote');
    }
    if (willEndAt.getTime() < willStartAt.getTime() + MIN_SESSION_DURATION_MINUTES * 60_000) {
      throw badRequest(
        'SESSION_TOO_SHORT',
        `Voting must stay open for at least ${MIN_SESSION_DURATION_MINUTES} minutes`,
      );
    }
    await this.change(id, { willStartAt, willEndAt, willSendEmail: input.sendOpenEmail });
    await planJob(this.deps, OPEN_PLANNED_VOTES_JOB, willStartAt);
    return this.sessions.getDetail(id, actor);
  }

  async cancel(id: string, actor: Actor): Promise<VotingSessionDto> {
    await this.change(id, NO_PLAN);
    return this.sessions.getDetail(id, actor);
  }

  private async change(id: string, plan: VotingPlan): Promise<void> {
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessions.sessionNotFound();
      assertFormSession(session);
      if (session.startsAt) {
        throw conflict('SESSION_ALREADY_STARTED', 'This session has already been started');
      }
      if (session.archivedAt) {
        throw conflict('SESSION_ARCHIVED', 'Unarchive the session before starting it');
      }
      await this.repo.updateSession(id, plan, tx);
    });
    await this.sessions.notifySessionChanged(id);
  }

  /** Opens every vote whose moment has come, also when that was while the server was down. */
  async openDue(now = new Date()): Promise<void> {
    for (const { id, name, willStartAt } of await this.repo.listDueToOpen(now)) {
      try {
        const isOpened = await this.sessions.openVoting(id, now, (session) => {
          // Changed, cancelled or opened by somebody in the meantime
          if (!session.willStartAt || !session.willEndAt || session.willStartAt > now) return null;
          return {
            endsAt: session.willEndAt,
            sendOpenEmail: session.willSendEmail,
            delayMs: JOB_DELAY_MS,
          };
        });
        if (isOpened) await this.record(name);
      } catch (err) {
        if (err instanceof AppError) {
          await this.giveUp(id, willStartAt, err);
        } else {
          this.deps.logger.error({ err, sessionId: id }, 'Could not open a planned vote yet');
        }
      }
    }
  }

  private record(name: string): Promise<void> {
    return this.deps.activity.record({
      action: 'voting.startedAsPlanned',
      actorKind: 'SYSTEM',
      details: { label: name },
    });
  }

  /** It stays closed, and the people who can open it by hand hear about it. */
  private async giveUp(id: string, willStartAt: Date | null, reason: AppError): Promise<void> {
    if (!(await this.repo.dropPlan(id, willStartAt))) return;
    this.deps.logger.warn({ sessionId: id, code: reason.code }, 'A planned vote could not open');
    const session = await this.repo.findSession(id);
    if (!session) return;
    await this.sessions.notifySessionChanged(id);
    const helpers = session.helpers.filter(({ role }) => role.permissions.includes('voting.run'));
    await this.deps.notifier.notify(
      {
        event: 'voting.notOpened',
        target: { type: 'votingSession', id },
        title: session.name,
        path: `/voting/${id}/manage`,
      },
      [
        ...session.scrutineers.map(({ userId }) => userId),
        ...helpers.map(({ userId }) => userId),
        ...(await this.repo.listAdministrators()),
      ],
    );
  }
}

export function openPlannedVotes(deps: AppDeps, now?: Date): Promise<void> {
  const repo = new VotingRepository(deps.prisma);
  return new PlannedVotes(repo, new VotingSessionsService(repo, deps), deps).openDue(now);
}
