import { type BallotInput, type Majority, parseMajorities, type VoterInput } from '@ga-app/shared';
import { ensureUserStubs } from '../../core/db/users.js';
import { confirmedVoters, type RegisteredVoter } from '../../core/delegations.js';
import { SESSION_ACCESS_INCLUDE } from '../../core/permissions/index.js';
import {
  Prisma,
  type PrismaClient,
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

const BALLOT_INCLUDE = {
  options: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.VotingBallotInclude;

export const SESSION_INCLUDE = SESSION_ACCESS_INCLUDE;

export type SessionRow = Prisma.VotingSessionGetPayload<{ include: typeof SESSION_INCLUDE }>;
export type BallotRow = Prisma.VotingBallotGetPayload<{ include: typeof BALLOT_INCLUDE }>;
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

export interface HelperInput {
  userId: string;
  roleId: string;
}

export interface OptionTotal {
  ballotId: string;
  optionId: string;
  totalWeight: bigint;
}

export interface PublicChoice {
  ballotId: string;
  optionId: string;
  ticketId: string;
  voterLabelSnapshot: string;
  weight: number;
}

export interface TicketTotals {
  totalWeight: number;
  votedWeight: number;
  presentWeight: number;
  remaining: number;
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

  listSessions(where: Prisma.VotingSessionWhereInput): Promise<SessionRow[]> {
    return this.prisma.votingSession.findMany({
      where,
      include: SESSION_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  findSession(id: string, tx: Tx = this.prisma): Promise<SessionRow | null> {
    return tx.votingSession.findUnique({ where: { id }, include: SESSION_INCLUDE });
  }

  /** The roll call of the event in which somebody was checked in last. */
  async findCurrentRollCall(eventId: string, tx: Tx = this.prisma): Promise<VotingSession | null> {
    const lastCheckIn = await tx.votingTicket.findFirst({
      where: {
        presentAt: { not: null },
        session: { type: 'ROLL_CALL', eventId, archivedAt: null },
      },
      orderBy: { presentAt: 'desc' },
      include: { session: true },
    });
    return lastCheckIn?.session ?? null;
  }

  async eventExists(id: string): Promise<boolean> {
    return (await this.prisma.gaEvent.count({ where: { id } })) > 0;
  }

  async createSession(
    data: Prisma.VotingSessionUncheckedCreateInput,
    scrutineers: readonly string[],
    helpers: readonly HelperInput[],
  ): Promise<string> {
    return this.transaction(async (tx) => {
      const created = await tx.votingSession.create({ data, select: { id: true } });
      await this.replaceScrutineers(tx, created.id, scrutineers);
      await this.replaceHelpers(tx, created.id, helpers);
      return created.id;
    });
  }

  async replaceScrutineers(
    tx: Tx,
    sessionId: string,
    scrutineers: readonly string[],
  ): Promise<void> {
    const userIds = [...new Set(scrutineers)];
    await ensureUserStubs(tx, userIds);
    await tx.votingScrutineer.deleteMany({ where: { sessionId, userId: { notIn: userIds } } });
    await tx.votingScrutineer.createMany({
      data: userIds.map((userId) => ({ sessionId, userId })),
      skipDuplicates: true,
    });
  }

  async replaceHelpers(tx: Tx, sessionId: string, helpers: readonly HelperInput[]): Promise<void> {
    await ensureUserStubs(
      tx,
      helpers.map((helper) => helper.userId),
    );
    await tx.votingHelper.deleteMany({ where: { sessionId } });
    await tx.votingHelper.createMany({
      data: helpers.map(({ userId, roleId }) => ({ sessionId, userId, roleId })),
      skipDuplicates: true,
    });
  }

  countRoles(ids: readonly string[]): Promise<number> {
    return this.prisma.permissionRole.count({ where: { id: { in: [...ids] } } });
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

  listBallots(sessionId: string, tx: Tx = this.prisma): Promise<BallotRow[]> {
    return tx.votingBallot.findMany({
      where: { sessionId },
      include: BALLOT_INCLUDE,
      orderBy: { sortOrder: 'asc' },
    });
  }

  /**
   * Every ballot gets one extra `isAbstain` option. Abstentions are then counted like any other
   * choice, which keeps `voting_results` at its four columns.
   */
  async replaceBallots(
    tx: Tx,
    sessionId: string,
    ballots: readonly NewBallot[],
    abstainLabel: string,
  ): Promise<void> {
    await tx.votingBallot.deleteMany({ where: { sessionId } });
    for (const [index, ballot] of ballots.entries()) {
      await tx.votingBallot.create({
        data: {
          sessionId,
          text: ballot.text,
          majority: ballot.majority,
          isApproval: ballot.isApproval,
          sortOrder: index,
          options: {
            create: [
              ...ballot.options.map((label, sortOrder) => ({ label, sortOrder, isAbstain: false })),
              { label: abstainLabel, sortOrder: ballot.options.length, isAbstain: true },
            ],
          },
        },
      });
    }
  }

  listTickets(
    sessionId: string,
    where: Prisma.VotingTicketWhereInput = {},
    tx: Tx = this.prisma,
  ): Promise<TicketRow[]> {
    return tx.votingTicket.findMany({
      where: { ...where, sessionId },
      include: TICKET_INCLUDE,
      orderBy: TICKET_ORDER,
    });
  }

  findTicket(sessionId: string, ticketId: string, tx: Tx = this.prisma): Promise<TicketRow | null> {
    return tx.votingTicket.findFirst({
      where: { id: ticketId, sessionId },
      include: TICKET_INCLUDE,
    });
  }

  /** Appends seats; `createdAt` is spaced by a millisecond so the roll keeps its input order. */
  async insertTickets(tx: Tx, sessionId: string, voters: readonly VoterInput[]): Promise<void> {
    await ensureUserStubs(
      tx,
      voters.flatMap((voter) => (voter.holderUserId ? [voter.holderUserId] : [])),
    );
    const last = await tx.votingTicket.findFirst({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const start = Math.max(Date.now(), (last?.createdAt.getTime() ?? 0) + 1);
    await tx.votingTicket.createMany({
      data: voters.map((voter, index) => ({
        sessionId,
        voterIdentifier: voter.voterIdentifier,
        label: voter.label,
        weight: voter.weight,
        holderUserId: voter.holderUserId,
        holderEmail: voter.holderEmail,
        isGuest: voter.isGuest,
        createdAt: new Date(start + index),
      })),
    });
    // Seats that only carry an e-mail address go straight to the member who already uses it.
    await tx.$executeRaw`
      UPDATE voting_tickets t
      SET holder_user_id = u.id
      FROM (
        SELECT LOWER(email) AS email, MIN(id) AS id
        FROM users WHERE email <> '' GROUP BY LOWER(email) HAVING COUNT(*) = 1
      ) u
      WHERE t.session_id = ${sessionId}
        AND t.holder_user_id IS NULL
        AND t.is_guest = false
        AND LOWER(t.holder_email) = u.email
    `;
  }

  async setTicketWeight(tx: Tx, ticketId: string, weight: number): Promise<void> {
    await tx.votingTicket.update({ where: { id: ticketId }, data: { weight } });
  }

  async deleteTicket(tx: Tx, sessionId: string, ticketId: string): Promise<number> {
    return (await tx.votingTicket.deleteMany({ where: { id: ticketId, sessionId } })).count;
  }

  async ticketTotals(sessionId: string, tx: Tx = this.prisma): Promise<TicketTotals> {
    const [row] = await tx.$queryRaw<
      Array<{ total: bigint; voted: bigint; present: bigint; remaining: bigint }>
    >`
      SELECT
        COALESCE(SUM(weight), 0)::bigint AS total,
        COALESCE(SUM(weight) FILTER (WHERE voted_at IS NOT NULL), 0)::bigint AS voted,
        COALESCE(SUM(weight) FILTER (WHERE present_at IS NOT NULL), 0)::bigint AS present,
        COUNT(*) FILTER (WHERE voted_at IS NULL) AS remaining
      FROM voting_tickets
      WHERE session_id = ${sessionId}
    `;
    return {
      totalWeight: Number(row?.total ?? 0n),
      votedWeight: Number(row?.voted ?? 0n),
      presentWeight: Number(row?.present ?? 0n),
      remaining: Number(row?.remaining ?? 0n),
    };
  }

  /** Returns the ids of seats that were opened for the first time. */
  async markSignedIn(sessionId: string, userId: string, now: Date): Promise<TicketRow[]> {
    const where = { sessionId, holderUserId: userId, signedInAt: null };
    const rows = await this.prisma.votingTicket.findMany({ where, select: { id: true } });
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    await this.prisma.votingTicket.updateMany({
      where: { ...where, id: { in: ids } },
      data: { signedInAt: now },
    });
    return this.listTickets(sessionId, { id: { in: ids } });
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
      select: {
        id: true,
        label: true,
        weight: true,
        session: { select: { id: true, name: true, endsAt: true } },
      },
      orderBy: TICKET_ORDER,
    });
  }

  // --- Vote submission -------------------------------------------------------------------------

  async lockSessionForVote(tx: Tx, sessionId: string): Promise<VotingSession | null> {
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
      ipAddress: string | null;
      userAgent: string | null;
      now: Date;
    },
  ): Promise<{ label: string; weight: number } | null> {
    const holder =
      params.holderUserId === null
        ? Prisma.sql`is_guest = true`
        : Prisma.sql`holder_user_id = ${params.holderUserId}`;
    const rows = await tx.$queryRaw<Array<{ label: string; weight: number }>>`
      UPDATE voting_tickets
      SET voted_at = ${params.now},
          signed_in_at = COALESCE(signed_in_at, ${params.now}),
          idempotency_key = ${params.idempotencyKey},
          ip_address = ${params.ipAddress},
          user_agent = ${params.userAgent}
      WHERE id = ${params.ticketId}
        AND session_id = ${params.sessionId}
        AND voted_at IS NULL
        AND ${holder}
      RETURNING label, weight
    `;
    return rows[0] ?? null;
  }

  /** `choices` must be in ballot order: a fixed order keeps concurrent votes free of deadlocks. */
  async addToTotals(
    tx: Tx,
    sessionId: string,
    choices: ReadonlyArray<{ ballotId: string; optionId: string }>,
    weight: number,
  ): Promise<void> {
    for (const choice of choices) {
      await tx.$executeRaw`
        INSERT INTO voting_results (session_id, ballot_id, option_id, total_weight)
        VALUES (${sessionId}, ${choice.ballotId}, ${choice.optionId}, ${weight})
        ON CONFLICT (ballot_id, option_id)
        DO UPDATE SET total_weight = voting_results.total_weight + EXCLUDED.total_weight
      `;
    }
  }

  async insertPublicChoices(
    tx: Tx,
    sessionId: string,
    ticket: { id: string; label: string },
    choices: ReadonlyArray<{ ballotId: string; optionId: string }>,
  ): Promise<void> {
    await tx.votingPublicChoice.createMany({
      data: choices.map((choice) => ({
        sessionId,
        ballotId: choice.ballotId,
        optionId: choice.optionId,
        ticketId: ticket.id,
        voterLabelSnapshot: ticket.label,
      })),
    });
  }

  // --- Results ---------------------------------------------------------------------------------

  async listTotals(sessionId: string): Promise<OptionTotal[]> {
    return this.prisma.votingResult.findMany({
      where: { sessionId },
      select: { ballotId: true, optionId: true, totalWeight: true },
    });
  }

  async replaceTotals(tx: Tx, sessionId: string, totals: readonly OptionTotal[]): Promise<void> {
    await tx.votingResult.deleteMany({ where: { sessionId } });
    await tx.votingResult.createMany({ data: totals.map((total) => ({ sessionId, ...total })) });
  }

  async listPublicChoices(sessionId: string): Promise<PublicChoice[]> {
    const choices = await this.prisma.votingPublicChoice.findMany({
      where: { sessionId },
      select: {
        ballotId: true,
        optionId: true,
        ticketId: true,
        voterLabelSnapshot: true,
        ticket: { select: { weight: true } },
      },
      orderBy: { voterLabelSnapshot: 'asc' },
    });
    return choices.map(({ ticket, ...choice }) => ({ ...choice, weight: ticket.weight }));
  }

  /** Only for a show of hands, where the scrutineer writes down every choice at once. */
  async replaceSeatChoices(
    tx: Tx,
    sessionId: string,
    choices: ReadonlyArray<Omit<PublicChoice, 'weight'>>,
  ): Promise<void> {
    await tx.votingPublicChoice.deleteMany({ where: { sessionId } });
    await tx.votingPublicChoice.createMany({
      data: choices.map((choice) => ({ sessionId, ...choice })),
    });
  }

  // --- Seats: presence, holders, guest codes ---------------------------------------------------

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

  async reassignTicket(
    tx: Tx,
    params: {
      sessionId: string;
      ticketId: string;
      previousHolderUserId: string | null;
      newHolderUserId: string;
      changedByUserId: string;
      reason: string;
    },
  ): Promise<boolean> {
    const updated = await tx.votingTicket.updateMany({
      where: { id: params.ticketId, sessionId: params.sessionId, votedAt: null },
      // The seat now belongs to a member: any guest code stops working at once.
      data: {
        holderUserId: params.newHolderUserId,
        holderEmail: null,
        isGuest: false,
        guestCodeHash: null,
        signedInAt: null,
      },
    });
    if (updated.count === 0) return false;
    await tx.ticketHolderChange.create({
      data: {
        ticketId: params.ticketId,
        previousHolderUserId: params.previousHolderUserId,
        newHolderUserId: params.newHolderUserId,
        changedByUserId: params.changedByUserId,
        reason: params.reason || null,
      },
    });
    return true;
  }

  listHolderChanges(where: Prisma.TicketHolderChangeWhereInput) {
    return this.prisma.ticketHolderChange.findMany({
      where,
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

  /**
   * The majorities of the organisation. Until this transaction ends nobody can change them, so a
   * change either reaches the ballots of a vote before it opens, or not at all.
   */
  async lockMajorities(tx: Tx): Promise<Majority[]> {
    const [row] = await tx.$queryRaw<{ majorities: unknown }[]>`
      SELECT majorities FROM app_configurations WHERE id = 1 FOR SHARE`;
    return parseMajorities(row?.majorities);
  }
}
