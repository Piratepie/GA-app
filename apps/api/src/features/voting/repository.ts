import type { BallotInput, Majority, VoterInput } from '@ga-app/shared';
import { ensureUserStubs } from '../../core/db/users.js';
import { confirmedVoters, type RegisteredVoter } from '../../core/delegations.js';
import {
  Prisma,
  type PrismaClient,
  type VotingBallot,
  type VotingSession,
  type VotingTicket,
} from '../../generated/prisma/client.js';

const HOLDER_SELECT = {
  select: { id: true, firstName: true, lastName: true, email: true, lastLoginAt: true },
} as const;

export const TICKET_INCLUDE = { holder: HOLDER_SELECT } satisfies Prisma.VotingTicketInclude;
const TICKET_ORDER = [
  { createdAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.VotingTicketOrderByWithRelationInput[];

export type TicketRow = Prisma.VotingTicketGetPayload<{ include: typeof TICKET_INCLUDE }>;
export type Tx = Prisma.TransactionClient;

/** What to store when there is no plan, or not any more. */
export const NO_PLAN = {
  willStartAt: null,
  willEndAt: null,
  willSendEmail: false,
  plannedById: null,
};

/** With its own copy of the majority instead of the id. */
export type NewBallot = Omit<BallotInput, 'majorityType'> & { majority: Majority };

/** Whose seats: the list of an event, or one vote. */
export type SeatOwner = { eventId: string } | { sessionId: string };

/** What was chosen, for one seat or as a total. `choice` is null for an abstention. */
export interface VoteRow {
  ballotId: string;
  choice: number | null;
  weight: bigint;
  /** Only when everybody may know who chose what. */
  ticket: { id: string; label: string } | null;
}

export interface Choice {
  ballotId: string;
  choice: number | null;
}

export interface TicketTotals {
  totalWeight: number;
  votedWeight: number;
  presentWeight: number;
}

const TX_OPTIONS = { maxWait: 15_000, timeout: 30_000 } as const;

export class VotingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(fn, TX_OPTIONS);
  }

  /**
   * Runs `fn` while holding the session row lock. Votes take the same row FOR SHARE, so a session
   * can never be stopped, edited or published halfway through somebody's vote.
   */
  withLockedSession<T>(
    sessionId: string,
    fn: (tx: Tx, session: VotingSession | null) => Promise<T>,
  ): Promise<T> {
    return this.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM voting_sessions WHERE id = ${sessionId} FOR UPDATE`;
      return fn(tx, await tx.votingSession.findUnique({ where: { id: sessionId } }));
    });
  }

  /**
   * The same for the list of an event. A vote that opens takes this lock too, so that it copies the
   * list either before or after a change.
   */
  async lockEvent(tx: Tx, eventId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM ga_events WHERE id = ${eventId} FOR NO KEY UPDATE`;
  }

  listSessions(
    where: Prisma.VotingSessionWhereInput,
  ): Promise<(VotingSession & { _count: { ballots: number } })[]> {
    return this.prisma.votingSession.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { _count: { select: { ballots: true } } },
    });
  }

  findSession(id: string, tx: Tx = this.prisma): Promise<VotingSession | null> {
    return tx.votingSession.findUnique({ where: { id } });
  }

  /**
   * The roll call of the event that opened last and has somebody present. A late correction in an
   * earlier one does not bring that one back.
   */
  findCurrentRollCall(eventId: string, tx: Tx = this.prisma): Promise<VotingSession | null> {
    return tx.votingSession.findFirst({
      where: {
        type: 'ROLL_CALL',
        eventId,
        archivedAt: null,
        tickets: { some: { presentAt: { not: null } } },
      },
      orderBy: { startsAt: 'desc' },
    });
  }

  /**
   * Votes and roll calls that already have their own copy of the seats and are not over yet. Until
   * this transaction ends nobody can stop or publish them, so their seats never change afterwards.
   */
  async lockRunning(tx: Tx, owner: SeatOwner, now: Date): Promise<VotingSession[]> {
    const isOwner =
      'eventId' in owner
        ? Prisma.sql`event_id = ${owner.eventId}`
        : Prisma.sql`id = ${owner.sessionId}`;
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM voting_sessions
      WHERE ${isOwner} AND starts_at IS NOT NULL AND NOT results_published
        AND (ends_at IS NULL OR ends_at > ${now})
      ORDER BY id
      FOR SHARE`;
    return tx.votingSession.findMany({
      where: { id: { in: rows.map(({ id }) => id) } },
      orderBy: { id: 'asc' },
    });
  }

  async findEvent(id: string): Promise<{ id: string; name: string } | null> {
    return this.prisma.gaEvent.findUnique({ where: { id }, select: { id: true, name: true } });
  }

  async createSession(
    data: Prisma.VotingSessionUncheckedCreateInput,
    tx: Tx = this.prisma,
  ): Promise<string> {
    return (await tx.votingSession.create({ data, select: { id: true } })).id;
  }

  async updateSession(
    id: string,
    data: Prisma.VotingSessionUncheckedUpdateInput,
    tx: Tx = this.prisma,
  ): Promise<void> {
    await tx.votingSession.update({ where: { id }, data });
  }

  listDueToOpen(now: Date) {
    return this.prisma.votingSession.findMany({
      where: { willStartAt: { lte: now }, startsAt: null },
      select: { id: true, name: true, willStartAt: true, plannedById: true },
      orderBy: { willStartAt: 'asc' },
    });
  }

  /** False when somebody changed the plan in the meantime. */
  async dropPlan(id: string, willStartAt: Date | null): Promise<boolean> {
    const { count } = await this.prisma.votingSession.updateMany({
      where: { id, willStartAt, startsAt: null },
      data: NO_PLAN,
    });
    return count > 0;
  }

  async deleteSession(id: string, tx: Tx): Promise<void> {
    await tx.votingSession.delete({ where: { id } });
  }

  listBallots(sessionId: string, tx: Tx = this.prisma): Promise<VotingBallot[]> {
    return tx.votingBallot.findMany({ where: { sessionId }, orderBy: { sortOrder: 'asc' } });
  }

  async replaceBallots(tx: Tx, sessionId: string, ballots: readonly NewBallot[]): Promise<void> {
    await tx.votingBallot.deleteMany({ where: { sessionId } });
    await tx.votingBallot.createMany({
      data: ballots.map((ballot, sortOrder) => ({ ...ballot, sessionId, sortOrder })),
    });
  }

  // --- Seats -----------------------------------------------------------------------------------

  listTickets(
    owner: SeatOwner,
    where: Prisma.VotingTicketWhereInput = {},
    tx: Tx = this.prisma,
  ): Promise<TicketRow[]> {
    return tx.votingTicket.findMany({
      where: { ...where, ...owner },
      include: TICKET_INCLUDE,
      orderBy: TICKET_ORDER,
    });
  }

  findTicket(owner: SeatOwner, ticketId: string, tx: Tx = this.prisma): Promise<TicketRow | null> {
    return tx.votingTicket.findFirst({
      where: { id: ticketId, ...owner },
      include: TICKET_INCLUDE,
    });
  }

  /** Appends seats; `createdAt` is spaced by a millisecond so the list keeps its input order. */
  async insertTickets(tx: Tx, owner: SeatOwner, voters: readonly VoterInput[]): Promise<void> {
    await ensureUserStubs(
      tx,
      voters.flatMap((voter) => (voter.holderUserId ? [voter.holderUserId] : [])),
    );
    const last = await tx.votingTicket.findFirst({
      where: owner,
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const start = Math.max(Date.now(), (last?.createdAt.getTime() ?? 0) + 1);
    await tx.votingTicket.createMany({
      data: voters.map((voter, index) => ({
        ...owner,
        voterIdentifier: voter.voterIdentifier,
        label: voter.label,
        weight: voter.weight,
        holderUserId: voter.holderUserId,
        holderEmail: voter.holderEmail,
        isGuest: voter.isGuest,
        createdAt: new Date(start + index),
      })),
    });
    const isOwner =
      'eventId' in owner
        ? Prisma.sql`t.event_id = ${owner.eventId}`
        : Prisma.sql`t.session_id = ${owner.sessionId}`;
    // Seats that only carry an e-mail address go straight to the member who already uses it.
    await tx.$executeRaw`
      UPDATE voting_tickets t
      SET holder_user_id = u.id
      FROM (
        SELECT LOWER(email) AS email, MIN(id) AS id
        FROM users WHERE email <> '' GROUP BY LOWER(email) HAVING COUNT(*) = 1
      ) u
      WHERE ${isOwner}
        AND t.holder_user_id IS NULL
        AND t.is_guest = false
        AND LOWER(t.holder_email) = u.email
    `;
  }

  /** Gives a vote its own copy of the list. Seats it already has stay as they are. */
  async copyEventSeats(
    tx: Tx,
    session: Pick<VotingSession, 'id' | 'eventId' | 'isWeighted'>,
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO voting_tickets
        (id, session_id, voter_identifier, label, weight, holder_user_id, holder_email, is_guest, created_at)
      SELECT gen_random_uuid()::text, ${session.id}, voter_identifier, label,
             CASE WHEN ${session.isWeighted} THEN weight ELSE 1 END,
             holder_user_id, holder_email, is_guest, created_at
      FROM voting_tickets
      WHERE event_id = ${session.eventId} AND (weight > 0 OR NOT ${session.isWeighted})
      ON CONFLICT (session_id, voter_identifier) DO NOTHING`;
  }

  async moveSeats(tx: Tx, sessionId: string, eventId: string): Promise<void> {
    await tx.votingTicket.updateMany({ where: { sessionId }, data: { sessionId: null, eventId } });
  }

  async deleteSeats(tx: Tx, owner: SeatOwner): Promise<void> {
    await tx.votingTicket.deleteMany({ where: owner });
  }

  async setTicketWeight(tx: Tx, ticketId: string, weight: number): Promise<void> {
    await tx.votingTicket.update({ where: { id: ticketId }, data: { weight } });
  }

  async deleteTicket(tx: Tx, owner: SeatOwner, ticketId: string): Promise<number> {
    return (await tx.votingTicket.deleteMany({ where: { id: ticketId, ...owner } })).count;
  }

  async ticketTotals(sessionId: string, tx: Tx = this.prisma): Promise<TicketTotals> {
    const [row] = await tx.$queryRaw<Array<{ total: bigint; voted: bigint; present: bigint }>>`
      SELECT
        COALESCE(SUM(weight), 0)::bigint AS total,
        COALESCE(SUM(weight) FILTER (WHERE voted_at IS NOT NULL), 0)::bigint AS voted,
        COALESCE(SUM(weight) FILTER (WHERE present_at IS NOT NULL), 0)::bigint AS present
      FROM voting_tickets
      WHERE session_id = ${sessionId}
    `;
    return {
      totalWeight: Number(row?.total ?? 0n),
      votedWeight: Number(row?.voted ?? 0n),
      presentWeight: Number(row?.present ?? 0n),
    };
  }

  /** Returns the ids of seats that were opened for the first time. */
  async markSignedIn(
    sessionId: string,
    userId: string,
    now: Date,
    { onlyPresent }: { onlyPresent: boolean },
  ): Promise<TicketRow[]> {
    const where = {
      sessionId,
      holderUserId: userId,
      signedInAt: null,
      ...(onlyPresent ? { presentAt: { not: null } } : {}),
    };
    const rows = await this.prisma.votingTicket.findMany({ where, select: { id: true } });
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    await this.prisma.votingTicket.updateMany({
      where: { ...where, id: { in: ids } },
      data: { signedInAt: now },
    });
    return this.listTickets({ sessionId }, { id: { in: ids } });
  }

  async markGuestSignedIn(ticketId: string, now: Date): Promise<boolean> {
    const updated = await this.prisma.votingTicket.updateMany({
      where: { id: ticketId, signedInAt: null },
      data: { signedInAt: now },
    });
    return updated.count > 0;
  }

  pendingTickets(userId: string, now: Date) {
    return this.prisma.votingTicket.findMany({
      where: {
        holderUserId: userId,
        votedAt: null,
        session: { startsAt: { lte: now }, endsAt: { gt: now }, archivedAt: null },
      },
      select: { id: true, label: true, weight: true, presentAt: true, session: true },
      orderBy: TICKET_ORDER,
    });
  }

  // --- Vote submission -------------------------------------------------------------------------

  /** Until this transaction ends, nobody can change, stop or publish it. */
  async lockShared(tx: Tx, sessionId: string): Promise<VotingSession | null> {
    await tx.$queryRaw`SELECT id FROM voting_sessions WHERE id = ${sessionId} FOR SHARE`;
    return tx.votingSession.findUnique({ where: { id: sessionId } });
  }

  /**
   * Claims a seat for exactly one vote. The holder is part of the WHERE clause, so a seat that is
   * reassigned at the same moment can only be used by whoever holds it when this statement runs.
   */
  async claimTicket(
    tx: Tx,
    params: {
      sessionId: string;
      ticketId: string;
      holderUserId: string | null;
      idempotencyKey: string;
      mustBePresent: boolean;
      ipAddress: string | null;
      userAgent: string | null;
      now: Date;
    },
  ): Promise<{ weight: number } | null> {
    const holder =
      params.holderUserId === null
        ? Prisma.sql`is_guest = true`
        : Prisma.sql`holder_user_id = ${params.holderUserId}`;
    const rows = await tx.$queryRaw<Array<{ weight: number }>>`
      UPDATE voting_tickets
      SET voted_at = ${params.now},
          signed_in_at = COALESCE(signed_in_at, ${params.now}),
          idempotency_key = ${params.idempotencyKey},
          ip_address = ${params.ipAddress},
          user_agent = ${params.userAgent}
      WHERE id = ${params.ticketId}
        AND session_id = ${params.sessionId}
        AND voted_at IS NULL
        AND (present_at IS NOT NULL OR NOT ${params.mustBePresent})
        AND ${holder}
      RETURNING weight
    `;
    return rows[0] ?? null;
  }

  /** `choices` must be in ballot order: a fixed order keeps concurrent votes free of deadlocks. */
  async addToTotals(
    tx: Tx,
    sessionId: string,
    choices: readonly Choice[],
    weight: number,
  ): Promise<void> {
    for (const { ballotId, choice } of choices) {
      await tx.$executeRaw`
        INSERT INTO votes (id, session_id, ballot_id, choice, weight)
        VALUES (gen_random_uuid()::text, ${sessionId}, ${ballotId}, ${choice}, ${weight})
        ON CONFLICT (ballot_id, choice) WHERE ticket_id IS NULL
        DO UPDATE SET weight = votes.weight + EXCLUDED.weight`;
    }
  }

  /** Only for a vote in which everybody may know who chose what. */
  async insertPublicVotes(
    tx: Tx,
    sessionId: string,
    ticket: { id: string; weight: number },
    choices: readonly Choice[],
  ): Promise<void> {
    await tx.vote.createMany({
      data: choices.map((choice) => ({
        ...choice,
        sessionId,
        ticketId: ticket.id,
        weight: ticket.weight,
      })),
    });
  }

  // --- Results ---------------------------------------------------------------------------------

  listVotes(sessionId: string): Promise<VoteRow[]> {
    return this.prisma.vote.findMany({
      where: { sessionId },
      select: {
        ballotId: true,
        choice: true,
        weight: true,
        ticket: { select: { id: true, label: true } },
      },
      orderBy: { ticket: { label: 'asc' } },
    });
  }

  /** Only for a show of hands, where somebody writes down the whole result at once. */
  async replaceVotes(
    tx: Tx,
    sessionId: string,
    votes: ReadonlyArray<Choice & { ticketId: string | null; weight: bigint }>,
  ): Promise<void> {
    await tx.vote.deleteMany({ where: { sessionId } });
    await tx.vote.createMany({ data: votes.map((vote) => ({ ...vote, sessionId })) });
  }

  // --- Seats: presence, holders, guest codes ---------------------------------------------------

  /** Gives a vote that opens the presence of the roll call. */
  async copyPresence(tx: Tx, sessionId: string, rollCallId: string): Promise<void> {
    await tx.$executeRaw`
      UPDATE voting_tickets t SET present_at = r.present_at
      FROM voting_tickets r
      WHERE t.session_id = ${sessionId} AND r.session_id = ${rollCallId}
        AND r.voter_identifier = t.voter_identifier`;
  }

  /** The open votes in which this roll call decides who can vote. They stay open until `tx` ends. */
  async lockVotesOf(tx: Tx, rollCallId: string, now: Date): Promise<VotingSession[]> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM voting_sessions
      WHERE applied_quorum->>'rollCallId' = ${rollCallId}
        AND type IN ('FORM_PUBLIC', 'FORM_SECRET')
        AND NOT results_published AND ends_at > ${now}
      ORDER BY id
      FOR SHARE`;
    return tx.votingSession.findMany({ where: { id: { in: rows.map(({ id }) => id) } } });
  }

  /** Makes `presentIds` the complete list of present seats and keeps existing check-in times. */
  async setPresentSeats(
    tx: Tx,
    sessionId: string,
    presentIds: readonly string[],
    now: Date,
  ): Promise<void> {
    await tx.votingTicket.updateMany({
      where: { sessionId, id: { notIn: [...presentIds] } },
      data: { presentAt: null },
    });
    await tx.votingTicket.updateMany({
      where: { sessionId, id: { in: [...presentIds] }, presentAt: null },
      data: { presentAt: now },
    });
  }

  async markPresent(
    tx: Tx,
    where: Prisma.VotingTicketWhereInput & { sessionId: string },
    now: Date | null,
  ): Promise<void> {
    await tx.votingTicket.updateMany({
      where: { ...where, ...(now ? { presentAt: null } : {}) },
      data: { presentAt: now },
    });
  }

  /** Members of the ready-made role: the badge is for the team, not for everybody who may look. */
  async listScrutineers(): Promise<string[]> {
    const members = await this.prisma.permissionRoleMember.findMany({
      where: { roleId: 'role-scrutineer' },
      select: { userId: true },
    });
    return members.map(({ userId }) => userId);
  }

  searchMembers(query: string, limit: number) {
    const contains = { contains: query, mode: 'insensitive' } as const;
    return this.prisma.user.findMany({
      where: {
        lastLoginAt: { not: null },
        OR: [
          { id: contains },
          { firstName: contains },
          { lastName: contains },
          { section: contains },
          { country: contains },
        ],
      },
      select: { id: true, firstName: true, lastName: true, section: true, country: true },
      orderBy: { id: 'asc' },
      take: limit,
    });
  }

  listOrganisations() {
    return this.prisma.nationalOrganisation.findMany({ select: { code: true, name: true } });
  }

  async userExists(id: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { id } })) > 0;
  }

  /** Who casts the vote of each National Organisation at the event, by its code. */
  confirmedVoters(eventId: string, tx: Tx = this.prisma): Promise<Map<string, RegisteredVoter>> {
    return confirmedVoters(tx, eventId);
  }

  /** False when the seat has voted already. */
  async setHolder(tx: Tx, ticketId: string, holderUserId: string): Promise<boolean> {
    const updated = await tx.votingTicket.updateMany({
      where: { id: ticketId, votedAt: null },
      // The seat now belongs to a member: any guest code stops working at once.
      data: {
        holderUserId,
        holderEmail: null,
        isGuest: false,
        guestCodeHash: null,
        signedInAt: null,
      },
    });
    return updated.count > 0;
  }

  async recordHolderChange(
    tx: Tx,
    data: {
      ticketId: string;
      previousHolderUserId: string | null;
      newHolderUserId: string;
      changedByUserId: string;
      reason: string;
    },
  ): Promise<void> {
    await tx.ticketHolderChange.create({ data: { ...data, reason: data.reason || null } });
  }

  listHolderChanges(where: Prisma.TicketHolderChangeWhereInput) {
    return this.prisma.ticketHolderChange.findMany({
      where,
      include: { ticket: { select: { voterIdentifier: true } } },
      orderBy: [{ changedAt: 'asc' }, { id: 'asc' }],
    });
  }

  async setGuestCode(sessionId: string, ticketId: string, hash: string): Promise<boolean> {
    const updated = await this.prisma.votingTicket.updateMany({
      where: { id: ticketId, sessionId, isGuest: true, votedAt: null },
      data: { guestCodeHash: hash },
    });
    return updated.count > 0;
  }

  findTicketRaw(ticketId: string, tx: Tx = this.prisma): Promise<VotingTicket | null> {
    return tx.votingTicket.findUnique({ where: { id: ticketId } });
  }

  async getDefaults(tx: Tx = this.prisma) {
    return tx.appConfiguration.findUnique({
      where: { id: 1 },
      select: { timezone: true, defaultLanguage: true },
    });
  }
}
