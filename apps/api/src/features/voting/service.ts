import crypto from 'node:crypto';
import {
  type BallotInput,
  type CreateVotingSessionInput,
  type EarlyEndDto,
  findOwnOrganisation,
  type GuestCodeDto,
  type HolderCandidateDto,
  MAX_VOTERS_PER_SESSION,
  MIN_SESSION_DURATION_MINUTES,
  parseGaRules,
  type RegisteredVotersDto,
  RoleMappingSchema,
  SESSION_PERMISSIONS,
  type SessionPermission,
  type StartVotingSessionInput,
  seatWeight,
  sessionPart,
  type TicketHistoryDto,
  type UpdateVotingSessionInput,
  type VoterInput,
  type VoterRollDto,
  type VotingSessionDto,
  type VotingSessionSummaryDto,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { fullName } from '../../core/db/users.js';
import { findPublishedWeights } from '../../core/db/voting-weights.js';
import { mayRepresent } from '../../core/delegations.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import { type CurrentUser, sessionPermissionsOf, sha256Hex } from '../../core/permissions/index.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import { Prisma, type User, type VotingSession } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import {
  holderName,
  isVisibleToMembers,
  sessionStatus,
  ticketStatus,
  toBallotDto,
  toSummaryDto,
  toTicketDto,
} from './mappers.js';
import { findQuorum } from './quorum.js';
import {
  type BallotRow,
  NO_PLAN,
  type SessionRow,
  type TicketRow,
  type Tx,
  type VotingRepository,
} from './repository.js';
import { createQrSecret } from './roll-call-qr.js';
import { eraseVoteTrails } from './vote-trails.js';
import { assertUniqueSeats } from './voter-roll.js';

const ABSTAIN_LABEL = 'Abstain';

export type Actor = Pick<
  CurrentUser,
  'id' | 'isAdmin' | 'isBanned' | 'permissions' | 'sectionCode' | 'country'
>;

/** Somebody with a role in the session that says something about votes. */
function helperOf(actor: Actor) {
  return {
    userId: actor.id,
    role: { permissions: { hasSome: [...SESSION_PERMISSIONS] } },
  };
}

export function assertFormSession(session: VotingSession): void {
  if (session.type !== 'FORM_PUBLIC' && session.type !== 'FORM_SECRET') {
    throw conflict('WRONG_SESSION_TYPE', 'This action is not available for this type of session');
  }
}

interface OpeningChoices {
  endsAt: Date;
  timezone?: string | undefined;
  sendOpenEmail: boolean;
  /** How much shorter than the minimum it may be, for the time between choosing and opening. */
  delayMs: number;
}

function endOfVoting({ minutes, endsAt }: StartVotingSessionInput, now: Date): Date {
  return minutes === undefined
    ? new Date(endsAt ?? now)
    : new Date(now.getTime() + minutes * 60_000);
}

const hasVoteTrail = (session: VotingSession | null): boolean =>
  session?.type === 'FORM_SECRET' && session.startsAt !== null && session.trailErasedAt === null;

export class VotingSessionsService {
  constructor(
    private readonly repo: VotingRepository,
    private readonly deps: Pick<
      AppDeps,
      'env' | 'jobs' | 'mail' | 'realtime' | 'logger' | 'notifier' | 'prisma'
    >,
  ) {}

  // --- Reading ---------------------------------------------------------------------------------

  async list(
    actor: Actor,
    filter: { archived: boolean; eventId?: string },
  ): Promise<VotingSessionSummaryDto[]> {
    const now = new Date();
    const visible: Prisma.VotingSessionWhereInput =
      sessionPart(actor.permissions).length > 0
        ? {}
        : {
            OR: [
              { publishedSince: { lte: now } },
              ...(actor.isBanned
                ? []
                : [
                    { scrutineers: { some: { userId: actor.id } } },
                    { helpers: { some: helperOf(actor) } },
                  ]),
            ],
          };
    const rows = await this.repo.listSessions({
      ...visible,
      archivedAt: filter.archived ? { not: null } : null,
      ...(filter.eventId ? { eventId: filter.eventId } : {}),
    });
    return rows.map((row) => toSummaryDto(row, sessionPermissionsOf(row, actor), now));
  }

  /** Loads a session the actor may see; drafts look like they do not exist to everyone else. */
  async requireVisible(id: string, actor: Actor): Promise<SessionRow> {
    const session = await this.repo.findSession(id);
    if (!session) throw this.sessionNotFound();
    const canManage = sessionPermissionsOf(session, actor).size > 0;
    if (!canManage && !isVisibleToMembers(session, new Date())) {
      throw this.sessionNotFound();
    }
    return session;
  }

  async getDetail(id: string, actor: Actor): Promise<VotingSessionDto> {
    const session = await this.requireVisible(id, actor);
    return this.describe(session, actor, sessionPermissionsOf(session, actor));
  }

  private async describe(
    session: SessionRow,
    actor: Actor,
    permissions: ReadonlySet<SessionPermission>,
  ): Promise<VotingSessionDto> {
    const { id } = session;
    const now = new Date();
    if (sessionStatus(session, now) === 'OPEN') {
      for (const ticket of await this.repo.markSignedIn(id, actor.id, now)) {
        this.publishTicket(id, ticket);
      }
    }
    const [ballots, tickets] = await Promise.all([
      this.repo.listBallots(id),
      this.repo.listTickets(id, permissions.size > 0 ? {} : { holderUserId: actor.id }),
    ]);
    const hasEnded = ['ENDED', 'PUBLISHED'].includes(sessionStatus(session, now));
    const holdsSeat = tickets.some((ticket) => ticket.holderUserId === actor.id);
    return {
      ...toSummaryDto(session, permissions, now),
      ballots: ballots.map(toBallotDto),
      tickets: tickets.map((ticket) => toTicketDto(ticket, actor.id)),
      countryVoter: holdsSeat || hasEnded ? null : await this.countryVoter(id, actor),
    };
  }

  /** Several people represent a National Organisation, and one of them votes (Statutes 34.1). */
  private async countryVoter(id: string, actor: Actor): Promise<VotingSessionDto['countryVoter']> {
    const own = findOwnOrganisation(actor, await this.repo.listOrganisations());
    if (!own) return null;
    const [ticket] = await this.repo.listTickets(id, { voterIdentifier: own.code, isGuest: false });
    // Given to an e-mail address of somebody who has not signed in yet: no name, but not free
    if (!ticket || (!ticket.holder && ticket.holderEmail)) return null;
    return { seat: ticket.label, name: holderName(ticket) };
  }

  // --- Lifecycle -------------------------------------------------------------------------------

  async create(input: CreateVotingSessionInput, actor: Actor): Promise<VotingSessionDto> {
    await this.assertEventExists(input.eventId);
    await this.assertRolesExist(input.helpers);
    // Whoever creates a vote can also run it, whatever else their roles allow.
    const scrutineers = actor.isAdmin ? input.scrutineers : [...input.scrutineers, actor.id];
    const id = await this.repo.createSession(
      {
        name: input.name,
        description: input.description,
        type: input.type,
        isWeighted: input.isWeighted,
        eventId: input.eventId,
        publishedSince: input.publishedSince ? new Date(input.publishedSince) : null,
        quorumRule: input.quorumRule,
        rollCallQrSecret: input.type === 'ROLL_CALL' ? createQrSecret() : null,
      },
      scrutineers,
      input.helpers,
    );
    return this.getDetail(id, actor);
  }

  async update(
    id: string,
    input: UpdateVotingSessionInput,
    actor: Actor,
  ): Promise<VotingSessionDto> {
    if (input.eventId !== undefined) await this.assertEventExists(input.eventId);
    const current = await this.repo.findSession(id);
    if (!current) throw this.sessionNotFound();
    this.assertMayChangeTeam(current, input, actor);
    if (input.helpers) await this.assertRolesExist(input.helpers);
    await this.editSetup(id, async (tx, session) => {
      const { scrutineers, helpers, publishedSince, ...plain } = input;
      // The form sends everything, also what did not change
      const before = current.scrutineers.map(({ userId }) => userId);
      const addedScrutineers = scrutineers?.filter((userId) => !before.includes(userId)) ?? [];
      const isOtherEvent = Boolean(plain.eventId) && plain.eventId !== session.eventId;
      if (addedScrutineers.length > 0 || isOtherEvent) {
        const holders = holdersOf(await this.repo.listTickets(id, {}, tx));
        await this.assertNoVoterCounts(tx, addedScrutineers, holders);
        if (isOtherEvent) await this.assertMayVoteAtAssembly(tx, holders, holders);
      }
      await this.repo.updateSession(
        id,
        {
          ...plain,
          ...(publishedSince === undefined
            ? {}
            : { publishedSince: publishedSince ? new Date(publishedSince) : null }),
        },
        tx,
      );
      if (scrutineers) await this.repo.replaceScrutineers(tx, id, scrutineers);
      if (helpers) await this.repo.replaceHelpers(tx, id, helpers);
    });
    return this.describeWith(id, actor, sessionPermissionsOf(current, actor));
  }

  async replaceBallots(
    id: string,
    ballots: readonly BallotInput[],
    actor: Actor,
  ): Promise<VotingSessionDto> {
    await this.editSetup(id, async (tx, session) => {
      if (session.type === 'ROLL_CALL') {
        throw badRequest('WRONG_SESSION_TYPE', 'A roll call does not have ballots');
      }
      await this.saveBallots(tx, id, ballots, await this.repo.listBallots(id, tx));
    });
    return this.getDetail(id, actor);
  }

  /**
   * Copies the majority of the settings into each ballot. One that is no longer in the settings can
   * stay, when a ballot from before had it.
   */
  private async saveBallots(
    tx: Tx,
    id: string,
    ballots: readonly BallotInput[],
    before: readonly BallotRow[],
  ): Promise<void> {
    const majorities = [
      ...(await this.repo.lockMajorities(tx)),
      ...before.map((ballot) => toBallotDto(ballot).majority),
    ];
    const rows = ballots.map(({ majorityType, ...ballot }) => {
      const majority = majorities.find((item) => item.id === majorityType);
      if (!majority) {
        throw badRequest('UNKNOWN_MAJORITY', 'This majority is not in the settings (any more)');
      }
      return { ...ballot, majority };
    });
    await this.repo.replaceBallots(tx, id, rows, ABSTAIN_LABEL);
  }

  async setArchived(id: string, archived: boolean, actor: Actor): Promise<VotingSessionDto> {
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessionNotFound();
      if (archived && sessionStatus(session, new Date()) === 'OPEN') {
        throw conflict('SESSION_ACTIVE', 'Stop the voting before archiving the session');
      }
      await this.repo.updateSession(
        id,
        {
          archivedAt: archived ? new Date() : null,
          ...NO_PLAN,
        },
        tx,
      );
    });
    return this.getDetail(id, actor);
  }

  async delete(id: string): Promise<void> {
    // The job that does this every minute only finds votes that still exist
    if (hasVoteTrail(await this.repo.findSession(id))) await eraseVoteTrails(this.deps);
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessionNotFound();
      if (sessionStatus(session, new Date()) === 'OPEN') {
        throw conflict('SESSION_ACTIVE', 'Stop the voting before deleting the session');
      }
      if (hasVoteTrail(session)) {
        throw conflict(
          'SESSION_IN_USE',
          'The database is still busy with this vote. Try again in a minute',
        );
      }
      await this.repo.deleteSession(id, tx);
    });
    await this.deps.notifier.forget({ type: 'votingSession', id });
    this.deps.realtime.publish(realtimeChannels.votingSession(id), 'session.deleted', {
      sessionId: id,
    });
  }

  async duplicate(id: string, actor: Actor): Promise<VotingSessionDto> {
    const source = await this.repo.findSession(id);
    if (!source) throw this.sessionNotFound();
    const [ballots, tickets] = await Promise.all([
      this.repo.listBallots(id),
      this.repo.listTickets(id),
    ]);
    const copyId = await this.repo.createSession(
      {
        name: `${source.name} (copy)`.slice(0, 200),
        description: source.description,
        type: source.type,
        isWeighted: source.isWeighted,
        eventId: source.eventId,
        quorumRule: source.quorumRule,
        rollCallQrSecret: source.type === 'ROLL_CALL' ? createQrSecret() : null,
      },
      source.scrutineers.map((entry) => entry.userId),
      source.helpers,
    );
    await this.repo.transaction(async (tx) => {
      const inputs = ballots.map(toBallotDto).map(({ text, majority, isApproval, options }) => ({
        text,
        majorityType: majority.id,
        isApproval,
        options: options.map((option) => option.label),
      }));
      await this.saveBallots(tx, copyId, inputs, ballots);
      if (tickets.length > 0) {
        await this.repo.insertTickets(tx, copyId, tickets.map(toCleanSeat));
      }
    });
    return this.describeWith(copyId, actor, sessionPermissionsOf(source, actor));
  }

  async start(id: string, input: StartVotingSessionInput, actor: Actor): Promise<VotingSessionDto> {
    await this.openVoting(id, new Date(), (session, now) => {
      if (!session.startsAt && !session.archivedAt && !isVisibleToMembers(session, now)) {
        throw conflict('SESSION_NOT_PUBLISHED', 'Publish the session before starting it');
      }
      return { ...input, endsAt: endOfVoting(input, now), delayMs: 5_000 };
    });
    return this.getDetail(id, actor);
  }

  /** By hand or as planned. False when `decide` says that it should not open after all. */
  async openVoting(
    id: string,
    now: Date,
    decide: (session: VotingSession, now: Date) => OpeningChoices | null,
  ): Promise<boolean> {
    const defaults = await this.repo.getDefaults();
    const choices = await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessionNotFound();
      if (session.type === 'IMMEDIATE' || session.type === 'ROLL_CALL') {
        throw badRequest('WRONG_SESSION_TYPE', 'Only form-based sessions can be started');
      }
      const chosen = decide(session, now);
      if (!chosen) return null;
      if (session.startsAt) {
        throw conflict('SESSION_ALREADY_STARTED', 'This session has already been started');
      }
      if (session.archivedAt) {
        throw conflict('SESSION_ARCHIVED', 'Unarchive the session before starting it');
      }
      const shortest = MIN_SESSION_DURATION_MINUTES * 60_000 - chosen.delayMs;
      if (chosen.endsAt.getTime() < now.getTime() + shortest) {
        throw badRequest(
          'SESSION_TOO_SHORT',
          `Voting must stay open for at least ${MIN_SESSION_DURATION_MINUTES} minutes`,
        );
      }
      // From here on, a change of the settings leaves the majorities of this vote alone.
      await this.repo.lockMajorities(tx);
      if ((await this.repo.listBallots(id, tx)).length === 0) {
        throw badRequest('NO_BALLOTS', 'Add at least one ballot before starting');
      }
      if ((await this.repo.ticketTotals(id, tx)).remaining === 0) {
        throw badRequest('NO_VOTERS', 'Add at least one voter before starting');
      }
      // Once more: roles change, and a copied vote has the seats of the old one
      const holders = holdersOf(await this.repo.listTickets(id, {}, tx));
      await this.assertMayHoldSeats(tx, session, holders, holders);
      await this.repo.updateSession(
        id,
        {
          startsAt: now,
          endsAt: chosen.endsAt,
          ...NO_PLAN,
          // Only a planned vote can still be a draft here
          ...(isVisibleToMembers(session, now) ? {} : { publishedSince: now }),
          timezone: chosen.timezone ?? defaults?.timezone ?? 'UTC',
          appliedQuorum: (await findQuorum(this.repo, session, tx)) ?? Prisma.DbNull,
        },
        tx,
      );
      return chosen;
    });
    if (!choices) return false;

    const [session, tickets] = await Promise.all([
      this.repo.findSession(id),
      this.repo.listTickets(id),
    ]);
    if (session) {
      this.publishSession(session, tickets, 'voting.session.started');
      await this.notifyVoters(session, tickets);
      if (choices.sendOpenEmail) {
        await this.sendOpenEmails(session, tickets, defaults?.defaultLanguage ?? 'en');
      }
    }
    return true;
  }

  async extend(id: string, endsAtIso: string, actor: Actor): Promise<VotingSessionDto> {
    const endsAt = new Date(endsAtIso);
    await this.changeOpenSession(id, (session) => {
      if (session.endsAt && endsAt <= session.endsAt) {
        throw badRequest('INVALID_END', 'The new end must be later than the current one');
      }
      return { endsAt };
    });
    return this.getDetail(id, actor);
  }

  async stop(id: string, actor: Actor): Promise<VotingSessionDto> {
    await this.changeOpenSession(id, () => ({ endsAt: new Date() }));
    return this.getDetail(id, actor);
  }

  /** Ends the session when every seat has voted; otherwise nothing changes. */
  async checkEarlyEnd(id: string, actor: Actor): Promise<EarlyEndDto> {
    if (!(await this.repo.findSession(id))) throw this.sessionNotFound();
    const everybodyVoted = (await this.repo.ticketTotals(id)).remaining === 0;
    if (everybodyVoted) {
      await this.changeOpenSession(id, () => ({ endsAt: new Date() }));
    }
    return { ...(await this.getDetail(id, actor)), ended: everybodyVoted };
  }

  private async changeOpenSession(
    id: string,
    change: (session: VotingSession) => { endsAt: Date },
  ): Promise<void> {
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessionNotFound();
      if (sessionStatus(session, new Date()) !== 'OPEN') {
        throw conflict('SESSION_NOT_ACTIVE', 'Voting is not open');
      }
      await this.repo.updateSession(id, change(session), tx);
    });
    await this.notifySessionChanged(id);
  }

  // --- Voter roll ------------------------------------------------------------------------------

  async getRoll(id: string, actor: Actor): Promise<VoterRollDto> {
    if (!(await this.repo.findSession(id))) throw this.sessionNotFound();
    const tickets = await this.repo.listTickets(id);
    const members = tickets.filter((ticket) => !ticket.isGuest);
    const withoutHolder = members.filter((ticket) => !ticket.holder);
    const neverSignedIn = members.filter((ticket) => ticket.holder && !ticket.holder.lastLoginAt);
    return {
      tickets: tickets.map((ticket) => toTicketDto(ticket, actor.id)),
      count: tickets.length,
      totalWeight: tickets.reduce((sum, ticket) => sum + ticket.weight, 0),
      missingHolderCount: withoutHolder.length + neverSignedIn.length,
      warnings: [
        ...withoutHolder.map((ticket) => `${ticket.label}: nobody holds this seat yet`),
        ...neverSignedIn.map(
          (ticket) => `${ticket.label}: ${ticket.holderUserId} has never signed in`,
        ),
      ],
    };
  }

  async addVoters(id: string, voters: readonly VoterInput[], actor: Actor): Promise<VoterRollDto> {
    await this.editSetup(id, (tx, session) => this.insertVoters(tx, session, voters));
    return this.getRoll(id, actor);
  }

  private async insertVoters(
    tx: Tx,
    session: VotingSession,
    voters: readonly VoterInput[],
  ): Promise<void> {
    const existing = await this.repo.listTickets(session.id, {}, tx);
    if (existing.length + voters.length > MAX_VOTERS_PER_SESSION) {
      throw badRequest(
        'TOO_MANY_VOTERS',
        `A session can have at most ${MAX_VOTERS_PER_SESSION} voters`,
      );
    }
    assertUniqueSeats(existing, voters);
    await this.repo.insertTickets(
      tx,
      session.id,
      voters.map((voter) => ({
        ...voter,
        weight: session.isWeighted ? voter.weight : 1,
        holderUserId: voter.isGuest ? null : voter.holderUserId,
      })),
    );
    // Checked afterwards, because a seat with only an e-mail address can get its holder just now
    const before = new Set(existing.map((ticket) => ticket.id));
    const seats = await this.repo.listTickets(session.id, {}, tx);
    const added = seats.filter((ticket) => !before.has(ticket.id));
    await this.assertMayHoldSeats(tx, session, holdersOf(added), holdersOf(seats));
  }

  async importFromSession(id: string, sourceId: string, actor: Actor): Promise<VoterRollDto> {
    const source = await this.repo.findSession(sourceId);
    if (!source) throw this.sessionNotFound();
    if (sessionPermissionsOf(source, actor).size === 0) {
      throw forbidden('FORBIDDEN', 'You cannot read the voter roll of the source session');
    }
    const seats = (await this.repo.listTickets(sourceId)).map(toCleanSeat);
    if (seats.length === 0) {
      throw badRequest('NO_VOTERS', 'The source session does not have any voters');
    }
    return this.addVoters(id, seats, actor);
  }

  /**
   * Makes the list follow the published weights of the assembly. Pressing it again after new
   * weights keeps the holders, and leaves seats alone that are not of a National Organisation.
   */
  async fillFromWeights(id: string, actor: Actor): Promise<VoterRollDto> {
    await this.editSetup(id, async (tx, session) => {
      if (!session.eventId) {
        throw badRequest('SESSION_WITHOUT_EVENT', 'Choose the event of this session first');
      }
      const published = await findPublishedWeights(tx, session.eventId);
      if (!published) {
        throw conflict('WEIGHTS_NOT_PUBLISHED', 'The voting weights are not published yet');
      }
      const seats = new Map(
        (await this.repo.listTickets(id, {}, tx)).map((seat) => [seat.voterIdentifier, seat]),
      );
      const added: VoterInput[] = [];
      for (const row of published.rows) {
        const { code, name } = row;
        const weight = seatWeight(row, session.isWeighted);
        const seat = seats.get(code);
        if (seat && weight === 0) {
          await this.repo.deleteTicket(tx, id, seat.id);
        } else if (seat) {
          await this.repo.setTicketWeight(tx, seat.id, weight);
        } else if (weight > 0) {
          added.push({
            voterIdentifier: code,
            label: name,
            weight,
            holderUserId: null,
            holderEmail: null,
            isGuest: false,
          });
        }
      }
      await this.insertVoters(tx, session, added);
    });
    return this.getRoll(id, actor);
  }

  async removeVoter(id: string, ticketId: string, actor: Actor): Promise<VoterRollDto> {
    await this.editSetup(id, async (tx) => {
      if ((await this.repo.deleteTicket(tx, id, ticketId)) === 0) throw this.ticketNotFound();
    });
    return this.getRoll(id, actor);
  }

  /** People a manager can hand a seat to: everybody who has signed in at least once. */
  async findHolderCandidates(query: string): Promise<HolderCandidateDto[]> {
    if (query.trim().length < 2) return [];
    const users = await this.repo.searchMembers(query.trim(), 20);
    return users.map((user) => ({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      section: user.section,
      country: user.country,
    }));
  }

  // --- Seats during the session ----------------------------------------------------------------

  async reassign(
    id: string,
    ticketId: string,
    input: { newHolderUserId: string; reason: string },
    actor: Actor,
  ): Promise<VotingSessionDto['tickets'][number]> {
    if (!(await this.repo.userExists(input.newHolderUserId))) {
      throw notFound('USER_NOT_FOUND', 'The new holder has never signed in to this app');
    }
    const previousHolder = await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessionNotFound();
      this.assertSeatsCanChange(session);
      const ticket = await this.repo.findTicket(id, ticketId, tx);
      if (!ticket) throw this.ticketNotFound();
      if (ticket.votedAt) throw this.alreadyVoted();
      if (ticket.holderUserId === input.newHolderUserId) {
        throw badRequest('SAME_HOLDER', 'This person already holds the seat');
      }
      const others = (await this.repo.listTickets(id, {}, tx)).filter(({ id }) => id !== ticketId);
      const { newHolderUserId } = input;
      await this.assertMayHoldSeats(
        tx,
        session,
        [newHolderUserId],
        [...holdersOf(others), newHolderUserId],
      );
      const done = await this.repo.reassignTicket(tx, {
        sessionId: id,
        ticketId,
        previousHolderUserId: ticket.holderUserId,
        newHolderUserId: input.newHolderUserId,
        changedByUserId: actor.id,
        reason: input.reason,
      });
      if (!done) throw this.alreadyVoted();
      return ticket.holderUserId;
    });

    const [session, updated] = await Promise.all([
      this.repo.findSession(id),
      this.repo.findTicket(id, ticketId),
    ]);
    if (!session || !updated) throw this.ticketNotFound();
    this.publishTicket(id, updated);
    for (const userId of [input.newHolderUserId, previousHolder]) {
      if (userId) this.publishToUser(userId, session, 'voting.ticket.reassigned');
    }
    if (sessionStatus(session, new Date()) === 'OPEN') await this.notifyVoters(session, [updated]);
    return toTicketDto(updated, actor.id);
  }

  /** What the confirmed registrations of the event would change. Seats that voted stay as they are. */
  async registeredVoters(id: string, tx?: Tx): Promise<RegisteredVotersDto> {
    const session = await this.repo.findSession(id, tx);
    if (!session) throw this.sessionNotFound();
    if (!session.eventId) return { changes: [], missing: [] };
    const voters = await this.repo.confirmedVoters(session.eventId, tx);
    const result: RegisteredVotersDto = { changes: [], missing: [] };
    for (const ticket of await this.repo.listTickets(id, { votedAt: null }, tx)) {
      const voter = voters.get(ticket.voterIdentifier);
      if (!voter) continue;
      if (!voter.userId) {
        result.missing.push(ticket.label);
      } else if (voter.userId !== ticket.holderUserId) {
        result.changes.push({
          ticketId: ticket.id,
          label: ticket.label,
          currentHolder: holderName(ticket) ?? ticket.holderUserId ?? ticket.holderEmail,
          newHolder: voter.name ?? voter.userId,
          newHolderUserId: voter.userId,
          proxyHolder: voter.proxyHolder,
        });
      }
    }
    return result;
  }

  /** Gives the seats of the National Organisations to whoever was registered and confirmed. */
  async assignRegisteredVoters(id: string, actor: Actor): Promise<RegisteredVotersDto> {
    const { changes, previousHolders } = await this.repo.withLockedSession(
      id,
      async (tx, session) => {
        if (!session) throw this.sessionNotFound();
        this.assertSeatsCanChange(session);
        const registered = await this.registeredVoters(id, tx);
        const tickets = await this.repo.listTickets(id, {}, tx);
        const holders = new Map(tickets.map((seat) => [seat.id, seat.holderUserId]));
        const changing = new Set(registered.changes.map((change) => change.ticketId));
        const newHolders = registered.changes.map((change) => change.newHolderUserId);
        await this.assertMayHoldSeats(tx, session, newHolders, [
          ...holdersOf(tickets.filter((seat) => !changing.has(seat.id))),
          ...newHolders,
        ]);
        for (const change of registered.changes) {
          const done = await this.repo.reassignTicket(tx, {
            sessionId: id,
            ticketId: change.ticketId,
            previousHolderUserId: holders.get(change.ticketId) ?? null,
            newHolderUserId: change.newHolderUserId,
            changedByUserId: actor.id,
            reason: change.proxyHolder ? `Proxy: ${change.proxyHolder}` : 'Voting Delegate',
          });
          if (!done) throw this.alreadyVoted();
        }
        const previous = registered.changes.map((change) => holders.get(change.ticketId));
        return { changes: registered.changes, previousHolders: previous };
      },
    );

    const session = await this.repo.findSession(id);
    if (!session) throw this.sessionNotFound();
    const ids = changes.map((change) => change.ticketId);
    for (const ticket of await this.repo.listTickets(id, { id: { in: ids } })) {
      this.publishTicket(id, ticket);
    }
    const people = [...changes.map((change) => change.newHolderUserId), ...previousHolders];
    for (const userId of new Set(people)) {
      if (userId) this.publishToUser(userId, session, 'voting.ticket.reassigned');
    }
    return this.registeredVoters(id);
  }

  async ticketHistory(id: string, ticketId: string): Promise<TicketHistoryDto> {
    if (!(await this.repo.findTicket(id, ticketId))) throw this.ticketNotFound();
    const changes = await this.repo.listHolderChanges({ ticketId });
    return {
      changes: changes.map((change) => ({
        previousHolderUserId: change.previousHolderUserId,
        newHolderUserId: change.newHolderUserId,
        changedByUserId: change.changedByUserId,
        reason: change.reason,
        changedAt: change.changedAt.toISOString(),
      })),
    };
  }

  async createGuestCode(
    id: string,
    ticketId: string,
    input: { sendEmail: boolean; email?: string },
  ): Promise<GuestCodeDto> {
    const session = await this.repo.findSession(id);
    const ticket = await this.repo.findTicket(id, ticketId);
    if (!session) throw this.sessionNotFound();
    if (!ticket) throw this.ticketNotFound();
    assertFormSession(session);
    if (ticket.votedAt) throw this.alreadyVoted();
    if (!ticket.isGuest) {
      throw conflict('NOT_A_GUEST_SEAT', 'Only guest seats can vote with a one-time code');
    }
    const email = input.email ?? ticket.holderEmail;
    if (input.sendEmail && !email) {
      throw badRequest('EMAIL_REQUIRED', 'This seat does not have an e-mail address');
    }

    const code = crypto.randomBytes(16).toString('base64url');
    if (!(await this.repo.setGuestCode(id, ticketId, sha256Hex(code)))) throw this.alreadyVoted();
    const voteUrl = `${this.webOrigin()}/vote/${id}?code=${code}`;

    let emailSent = false;
    if (input.sendEmail && email) {
      // Sent directly rather than queued: a queued job would store the code in plain text.
      try {
        const defaults = await this.repo.getDefaults();
        await this.deps.mail.sendTemplatedEmail({
          to: email,
          templateKey: 'notify-guest-voting-code',
          locale: defaults?.defaultLanguage ?? 'en',
          variables: { user: ticket.label, title: session.name, url: voteUrl },
        });
        emailSent = true;
      } catch {
        this.deps.logger.warn({ sessionId: id, ticketId }, 'Guest code e-mail was not delivered');
      }
    }
    const updated = await this.repo.findTicket(id, ticketId);
    if (updated) this.publishTicket(id, updated);
    return { code, voteUrl, emailSent };
  }

  // --- Notifications ---------------------------------------------------------------------------

  /** Status only: never which option was chosen, and never a secret. */
  publishTicket(sessionId: string, ticket: TicketRow): void {
    this.deps.realtime.publish(realtimeChannels.votingSession(sessionId), 'ticket.updated', {
      ticketId: ticket.id,
      status: ticketStatus(ticket),
      signedInAt: iso(ticket.signedInAt),
      votedAt: iso(ticket.votedAt),
      presentAt: iso(ticket.presentAt),
    });
  }

  async notifySessionChanged(id: string): Promise<void> {
    const session = await this.repo.findSession(id);
    if (!session) return;
    this.publishSession(session, await this.repo.listTickets(id), 'voting.session.updated');
  }

  private publishSession(
    session: SessionRow,
    tickets: readonly TicketRow[],
    event: 'voting.session.started' | 'voting.session.updated',
  ): void {
    this.deps.realtime.publish(
      realtimeChannels.votingSession(session.id),
      'session.updated',
      this.sessionPayload(session),
    );
    // Tells the whole plenary to look again, also people without a seat. It says nothing about the vote.
    if (session.eventId) {
      this.deps.realtime.publish(realtimeChannels.agenda(session.eventId), 'voting.updated', {
        eventId: session.eventId,
      });
    }
    for (const userId of new Set(tickets.map((ticket) => ticket.holderUserId))) {
      if (userId) this.publishToUser(userId, session, event);
    }
  }

  /** Everybody who holds a seat, the person who opened the vote included. */
  private notifyVoters(session: SessionRow, tickets: readonly TicketRow[]): Promise<void> {
    return this.deps.notifier.notify(
      {
        event: 'voting.opened',
        target: { type: 'votingSession', id: session.id },
        title: session.name,
        path: `/voting/${session.id}`,
      },
      tickets.flatMap((ticket) => ticket.holderUserId ?? []),
    );
  }

  private publishToUser(userId: string, session: SessionRow, event: string): void {
    // Somebody can have a seat in a draft already, and must not hear its name yet.
    if (!isVisibleToMembers(session, new Date())) return;
    this.deps.realtime.publish(realtimeChannels.user(userId), event, this.sessionPayload(session));
  }

  private sessionPayload(session: SessionRow) {
    return {
      sessionId: session.id,
      name: session.name,
      status: sessionStatus(session, new Date()),
      endsAt: iso(session.endsAt),
    };
  }

  private async sendOpenEmails(
    session: SessionRow,
    tickets: readonly TicketRow[],
    locale: string,
  ): Promise<void> {
    const recipients = new Map<string, string>();
    for (const ticket of tickets) {
      const email = (ticket.holder?.email || ticket.holderEmail || '').toLowerCase();
      if (!email || ticket.isGuest || recipients.has(email)) continue;
      recipients.set(email, ticket.holder?.firstName || ticket.label);
    }
    await queueEmails(
      this.deps,
      [...recipients].map(([to, user]) => ({
        to,
        templateKey: 'notify-voting-open',
        locale,
        variables: {
          user,
          title: session.name,
          url: webUrl(this.deps, `/voting/${session.id}`),
        },
      })),
    );
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private assertSeatsCanChange(session: VotingSession): void {
    const status = sessionStatus(session, new Date());
    if (status === 'ENDED' || status === 'PUBLISHED') {
      throw conflict('SESSION_ENDED', 'Seats can no longer be reassigned: voting has ended');
    }
  }

  /** For a change after which the actor may have lost access, such as leaving the scrutineers. */
  private async describeWith(
    id: string,
    actor: Actor,
    permissions: ReadonlySet<SessionPermission>,
  ): Promise<VotingSessionDto> {
    const session = await this.repo.findSession(id);
    if (!session) throw this.sessionNotFound();
    return this.describe(session, actor, permissions);
  }

  /** Setup (details, ballots, roll) is frozen as soon as voting starts or results are published. */
  private editSetup(
    id: string,
    fn: (tx: Tx, session: VotingSession) => Promise<void>,
  ): Promise<void> {
    return this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessionNotFound();
      if (session.startsAt || session.resultsPublished) {
        throw conflict(
          'SESSION_LOCKED',
          'The session can no longer be changed after voting started',
        );
      }
      await fn(tx, session);
    });
  }

  private async assertRolesExist(helpers: ReadonlyArray<{ roleId: string }>): Promise<void> {
    const ids = [...new Set(helpers.map((helper) => helper.roleId))];
    if ((await this.repo.countRoles(ids)) !== ids.length) {
      throw badRequest('ROLE_NOT_FOUND', 'One of the chosen roles does not exist any more');
    }
  }

  /** Otherwise somebody who may only edit the setup could appoint themselves as scrutineer. */
  private assertMayChangeTeam(
    session: SessionRow,
    input: Pick<UpdateVotingSessionInput, 'scrutineers' | 'helpers'>,
    actor: Actor,
  ): void {
    const list = (entries: readonly string[]) => [...new Set(entries)].sort().join();
    const helper = (entry: { userId: string; roleId: string }) => `${entry.userId}:${entry.roleId}`;
    const isSame =
      (!input.scrutineers ||
        list(input.scrutineers) === list(session.scrutineers.map((entry) => entry.userId))) &&
      (!input.helpers || list(input.helpers.map(helper)) === list(session.helpers.map(helper)));
    if (isSame || sessionPermissionsOf(session, actor).size === SESSION_PERMISSIONS.length) return;
    throw forbidden('FORBIDDEN', 'Only scrutineers can change who works on this voting session');
  }

  private async assertEventExists(eventId: string | null): Promise<void> {
    if (eventId !== null && !(await this.repo.eventExists(eventId))) {
      throw badRequest('EVENT_NOT_FOUND', 'The selected event does not exist');
    }
  }

  /**
   * Checks only who gets a seat now. A mistake in another seat must not stop the chair from giving
   * this one to the right person during the assembly. `all` is every holder after the change.
   */
  private async assertMayHoldSeats(
    tx: Tx,
    session: Pick<VotingSession, 'id' | 'eventId'>,
    added: readonly string[],
    all: readonly string[],
  ): Promise<void> {
    if (added.length === 0) return;
    const scrutineers = await tx.votingScrutineer.findMany({ where: { sessionId: session.id } });
    await this.assertNoVoterCounts(
      tx,
      scrutineers.map(({ userId }) => userId),
      added,
    );
    if (session.eventId) await this.assertMayVoteAtAssembly(tx, added, all);
  }

  /** Statutes 38.8(b): scrutineers must not have the right to vote. */
  private async assertNoVoterCounts(
    tx: Tx,
    scrutineers: readonly string[],
    holders: readonly string[],
  ): Promise<void> {
    const both = scrutineers.filter((userId) => holders.includes(userId));
    if (both.length === 0) return;
    const people = await tx.user.findMany({ where: { id: { in: both } } });
    throw conflict(
      'SCRUTINEER_IS_VOTER',
      `${people.map(nameOf).join(', ')}: a scrutineer cannot have a seat in the same vote`,
    );
  }

  /** The rules for delegates and proxies (Statutes 19.1b and 38.4), for seats given by hand. */
  private async assertMayVoteAtAssembly(
    tx: Tx,
    added: readonly string[],
    all: readonly string[],
  ): Promise<void> {
    const config = await tx.appConfiguration.findUnique({
      where: { id: 1 },
      select: { gaRules: true, roleMapping: true },
    });
    const { maxProxies } = parseGaRules(config?.gaRules);
    const roleMapping = RoleMappingSchema.safeParse(config?.roleMapping).data;
    const people = await tx.user.findMany({ where: { id: { in: [...new Set(added)] } } });

    const excluded = people.filter((person) => !mayRepresent(person.roles, roleMapping));
    if (excluded.length > 0) {
      throw badRequest(
        'MAY_NOT_REPRESENT',
        `${excluded.map(nameOf).join(', ')}: members of the International Board, the Arbitration Board, the Audit Commission and the GA CT cannot have a seat in a vote of the assembly`,
      );
    }
    const overLimit = people.filter(
      (person) => all.filter((userId) => userId === person.id).length > 1 + maxProxies,
    );
    if (overLimit.length > 0) {
      throw conflict(
        'TOO_MANY_PROXIES',
        `${overLimit.map(nameOf).join(', ')} would have more than one own vote and ${maxProxies} proxies`,
      );
    }
  }

  webOrigin(): string {
    return this.deps.env.APP_ORIGIN.replace(/\/+$/, '');
  }

  sessionNotFound() {
    return notFound('VOTING_SESSION_NOT_FOUND', 'Voting session not found');
  }

  ticketNotFound() {
    return notFound('TICKET_NOT_FOUND', 'Voting seat not found');
  }

  alreadyVoted() {
    return conflict('ALREADY_VOTED', 'This seat has already voted');
  }
}

const nameOf = (user: User): string => fullName(user) || user.id;

const holdersOf = (tickets: readonly TicketRow[]): string[] =>
  tickets.flatMap((ticket) => ticket.holderUserId ?? []);

/** Copies who may vote, never anything about how or whether they voted. */
function toCleanSeat(ticket: TicketRow): VoterInput {
  return {
    voterIdentifier: ticket.voterIdentifier,
    label: ticket.label,
    weight: ticket.weight,
    holderUserId: ticket.holderUserId,
    holderEmail: ticket.holderEmail,
    isGuest: ticket.isGuest,
  };
}
