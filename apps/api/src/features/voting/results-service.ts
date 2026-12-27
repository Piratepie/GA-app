import {
  approvalOutcome,
  type ImmediateResultsInput,
  lacksQuorum,
  type QuorumDto,
  type RollCallCheckInDto,
  type RollCallCheckInInput,
  type RollCallQrTokenDto,
  type VotingResultsDto,
  type VotingSessionDto,
  type VotingTicketDto,
} from '@ga-app/shared';
import type { BadgeAwarder } from '../../core/badges/awarder.js';
import { badRequest, conflict, forbidden, tooManyRequests } from '../../core/errors.js';
import { sessionPermissionsOf } from '../../core/permissions/index.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import { buildXlsx, type SheetSpec } from '../../core/spreadsheet.js';
import { Prisma, type VotingSession } from '../../generated/prisma/client.js';
import { holderName, resolveRules, sessionStatus, toTicketDto } from './mappers.js';
import { findQuorum } from './quorum.js';
import type {
  BallotRow,
  OptionTotal,
  PublicChoice,
  SessionRow,
  TicketRow,
  Tx,
  VotingRepository,
} from './repository.js';
import { loadResults } from './results-loader.js';
import { issueQrCode, verifyCheckIn } from './roll-call-qr.js';
import type { Actor, VotingSessionsService } from './service.js';

/** Few enough that nobody can guess the number on the screen. */
const MAX_CHECK_IN_TRIES = 5;
const CHECK_IN_WINDOW_MS = 60_000;

const CHECK_IN_ERRORS = {
  INVALID_QR_TOKEN: 'This QR code has expired. Scan the current one.',
  CHECK_IN_NUMBER_TOO_EARLY: 'Type the number that comes after the QR code you scanned.',
  WRONG_CHECK_IN_NUMBER: 'This number is not on the screen now.',
} as const;

const MAJORITY_LABELS = {
  RELATIVE: 'Relative majority',
  SIMPLE: 'Simple majority',
  TWO_THIRDS: 'Two-thirds majority',
} as const;

const WINNER_LABELS = {
  ADOPTED: 'Adopted',
  REJECTED: 'Rejected',
  ELECTED: 'Elected',
} as const;

/** A roll call has no secrets for its helpers: its result is the list they tick off. */
function mayPreview(session: SessionRow, actor: Actor): boolean {
  const permissions = sessionPermissionsOf(session, actor);
  return (
    permissions.has('voting.view') ||
    permissions.has('voting.run') ||
    permissions.has('voting.publish') ||
    (session.type === 'ROLL_CALL' && permissions.size > 0)
  );
}

export class VotingResultsService {
  private readonly checkInTries = new FixedWindowLimiter(MAX_CHECK_IN_TRIES, CHECK_IN_WINDOW_MS);

  constructor(
    private readonly repo: VotingRepository,
    private readonly sessions: VotingSessionsService,
    private readonly badges: BadgeAwarder,
  ) {}

  // --- Results ---------------------------------------------------------------------------------

  async getResults(id: string, actor: Actor): Promise<VotingResultsDto> {
    const session = await this.sessions.requireVisible(id, actor);
    this.assertMayReadResults(session, actor);
    return loadResults(this.repo, session);
  }

  /** Who is present now; the results have who was present at the time of the vote. */
  async getQuorum(id: string): Promise<QuorumDto | null> {
    const session = await this.repo.findSession(id);
    if (!session) throw this.sessions.sessionNotFound();
    return findQuorum(this.repo, session);
  }

  private assertMayReadResults(session: SessionRow, actor: Actor): void {
    if (session.resultsPublished) return;
    if (!mayPreview(session, actor)) {
      throw forbidden('RESULTS_NOT_PUBLISHED', 'The results have not been published yet');
    }
    // Not even an administrator may see how an open vote is going.
    if (sessionStatus(session, new Date()) === 'OPEN') {
      throw conflict('SESSION_ACTIVE', 'Results are available once voting has ended');
    }
  }

  async publish(id: string, actor: Actor): Promise<VotingSessionDto> {
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessions.sessionNotFound();
      if (session.resultsPublished) return;
      const status = sessionStatus(session, new Date());
      if (status === 'OPEN') {
        throw conflict('SESSION_ACTIVE', 'Stop the voting before publishing the results');
      }
      if (session.type !== 'IMMEDIATE' && session.type !== 'ROLL_CALL' && status !== 'ENDED') {
        throw conflict('SESSION_NOT_ENDED', 'There are no results to publish yet');
      }
      await this.markPublished(tx, session);
    });
    await this.awardBadges(id);
    await this.sessions.notifySessionChanged(id);
    return this.sessions.getDetail(id, actor);
  }

  /** Entering counts and publishing them are two permissions, although one request can do both. */
  private async assertMayPublish(id: string, actor: Actor): Promise<void> {
    const session = await this.sessions.requireVisible(id, actor);
    if (!sessionPermissionsOf(session, actor).has('voting.publish')) {
      throw forbidden('FORBIDDEN', 'Your roles do not allow publishing the results');
    }
  }

  private async markPublished(tx: Tx, session: VotingSession): Promise<void> {
    const now = new Date();
    const defaults = await this.repo.getDefaults(tx);
    await this.repo.updateSession(
      session.id,
      {
        appliedMajorityRules: { ...resolveRules(session, defaults?.votingRules) },
        resultsPublished: true,
        // A form vote already has the quorum of the moment it started.
        ...(session.startsAt
          ? {}
          : { appliedQuorum: (await findQuorum(this.repo, session, tx)) ?? Prisma.DbNull }),
        publishedAt: now,
        // Published results must be reachable for members, also when the session was still a draft.
        ...(session.publishedSince && session.publishedSince <= now ? {} : { publishedSince: now }),
      },
      tx,
    );
  }

  // --- Immediate (show of hands) ---------------------------------------------------------------

  async saveImmediate(
    id: string,
    input: ImmediateResultsInput,
    actor: Actor,
  ): Promise<VotingResultsDto> {
    if (input.publish) await this.assertMayPublish(id, actor);
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessions.sessionNotFound();
      if (session.type !== 'IMMEDIATE') {
        throw badRequest('WRONG_SESSION_TYPE', 'Only immediate sessions accept manual counts');
      }
      this.assertNotPublished(session);
      const seatsWithChoice = input.ballotCounts.flatMap((count) =>
        Object.keys(count.seatChoices ?? {}),
      );
      // Whoever voted on something took part, also when their box was not ticked.
      const participants = [...new Set([...input.participantSeatIds, ...seatsWithChoice])];
      const tickets = await this.repo.listTickets(id, {}, tx);
      assertKnownSeats(tickets, participants);
      const ballots = await this.repo.listBallots(id, tx);
      // Statutes 33.8(a): not more votes than of the seats that took part, when those were ticked.
      const counted = new Set(input.participantSeatIds.length > 0 ? participants : []);
      const maxWeight = tickets
        .filter((ticket) => counted.size === 0 || counted.has(ticket.id))
        .reduce((sum, ticket) => sum + ticket.weight, 0);
      await this.repo.replaceTotals(tx, id, toOptionTotals(ballots, input.ballotCounts, maxWeight));
      await this.repo.replaceSeatChoices(
        tx,
        id,
        toSeatChoices(ballots, input.ballotCounts, tickets),
      );
      await this.repo.setPresentSeats(tx, id, participants, new Date());
      if (input.publish) await this.markPublished(tx, session);
    });
    if (input.publish) await this.awardBadges(id);
    await this.sessions.notifySessionChanged(id);
    return this.getResults(id, actor);
  }

  // --- Roll call -------------------------------------------------------------------------------

  async qrToken(id: string): Promise<RollCallQrTokenDto> {
    const session = await this.repo.findSession(id);
    if (!session) throw this.sessions.sessionNotFound();
    const secret = this.requireRollCallSecret(session);
    this.assertNotPublished(session);
    const now = new Date();
    const { token, number, expiresAt } = issueQrCode(secret, id, now);
    return {
      token,
      checkInUrl: `${this.sessions.webOrigin()}/voting/${id}/check-in?token=${token}`,
      number,
      expiresAt: expiresAt.toISOString(),
      now: now.toISOString(),
    };
  }

  async checkIn(
    id: string,
    input: RollCallCheckInInput,
    actor: Actor,
  ): Promise<RollCallCheckInDto> {
    const session = await this.sessions.requireVisible(id, actor);
    const secret = this.requireRollCallSecret(session);
    this.assertNotPublished(session);
    if (!this.checkInTries.hit(`${id}:${actor.id}`)) {
      throw tooManyRequests('TOO_MANY_CHECK_INS', 'Too many attempts. Wait a minute.');
    }
    const outcome = verifyCheckIn(secret, id, input, new Date());
    if (outcome !== 'OK') throw badRequest(outcome, CHECK_IN_ERRORS[outcome]);
    await this.changePresence(id, (tx) =>
      this.repo.markPresent(tx, { sessionId: id, holderUserId: actor.id }, new Date()),
    );
    const seats = await this.repo.listTickets(id, { holderUserId: actor.id });
    const first = seats.find((seat) => seat.presentAt)?.presentAt;
    if (!first) throw forbidden('NOT_SEAT_HOLDER', 'You do not hold a seat in this roll call');
    for (const seat of seats) this.sessions.publishTicket(id, seat);
    await this.badges.awardIfEligible(actor.id, 'PRESENT');
    return { presentAt: first.toISOString(), seats: seats.map((seat) => seat.label) };
  }

  async setPresence(
    id: string,
    ticketId: string,
    present: boolean,
    actor: Actor,
  ): Promise<VotingTicketDto> {
    await this.changePresence(id, (tx) =>
      this.repo.markPresent(tx, { sessionId: id, id: ticketId }, present ? new Date() : null),
    );
    const ticket = await this.repo.findTicket(id, ticketId);
    if (!ticket) throw this.sessions.ticketNotFound();
    this.sessions.publishTicket(id, ticket);
    return toTicketDto(ticket, actor.id);
  }

  async saveRollCall(
    id: string,
    input: { presentSeatIds?: string[]; publish: boolean },
    actor: Actor,
  ): Promise<VotingResultsDto> {
    if (input.publish) await this.assertMayPublish(id, actor);
    if (input.presentSeatIds) await this.assertMayCheckIn(id, actor);
    await this.changePresence(id, async (tx, session) => {
      if (input.presentSeatIds) {
        assertKnownSeats(await this.repo.listTickets(id, {}, tx), input.presentSeatIds);
        await this.repo.setPresentSeats(tx, id, input.presentSeatIds, new Date());
      }
      if (input.publish) await this.markPublished(tx, session);
    });
    if (input.publish) await this.awardBadges(id);
    await this.sessions.notifySessionChanged(id);
    return this.getResults(id, actor);
  }

  /**
   * After publishing. A vote only counts for its scrutineers: who took part in it is not for others
   * to see. A roll call counts for who was present, also for seats that were ticked off by hand.
   * Those wait until now, because a wrong tick can be cleared, but a badge stays.
   */
  private async awardBadges(id: string): Promise<void> {
    const session = await this.repo.findSession(id);
    if (!session) return;
    if (session.type !== 'ROLL_CALL') {
      const team = [
        ...new Set([...session.scrutineers, ...session.helpers].map(({ userId }) => userId)),
      ];
      await runInBatches(team, (userId) =>
        this.badges.awardIfEligible(userId, 'SCRUTINEER', 'MASTER_COUNTER'),
      );
      return;
    }
    const seats = await this.repo.listTickets(id);
    const present = [
      ...new Set(seats.flatMap((seat) => (seat.presentAt && seat.holderUserId) || [])),
    ];
    await runInBatches(present, (userId) => this.badges.awardIfEligible(userId, 'PRESENT'));
  }

  private async assertMayCheckIn(id: string, actor: Actor): Promise<void> {
    const session = await this.sessions.requireVisible(id, actor);
    if (!sessionPermissionsOf(session, actor).has('voting.checkin')) {
      throw forbidden('FORBIDDEN', 'Your roles do not allow changing who is present');
    }
  }

  private changePresence(
    id: string,
    fn: (tx: Tx, session: VotingSession) => Promise<void>,
  ): Promise<void> {
    return this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw this.sessions.sessionNotFound();
      if (session.type !== 'ROLL_CALL') throw this.notARollCall();
      this.assertNotPublished(session);
      await fn(tx, session);
    });
  }

  private requireRollCallSecret(session: VotingSession): string {
    if (session.type !== 'ROLL_CALL' || !session.rollCallQrSecret) throw this.notARollCall();
    return session.rollCallQrSecret;
  }

  private notARollCall() {
    return badRequest('WRONG_SESSION_TYPE', 'This session is not a roll call');
  }

  private assertNotPublished(session: VotingSession): void {
    if (session.resultsPublished) {
      throw conflict('RESULTS_ALREADY_PUBLISHED', 'The results have already been published');
    }
  }

  // --- Excel exports ---------------------------------------------------------------------------

  async exportResults(id: string, actor: Actor): Promise<{ name: string; file: Buffer }> {
    const session = await this.sessions.requireVisible(id, actor);
    this.assertMayReadResults(session, actor);
    const results = await loadResults(this.repo, session);
    const hasQuorum = !lacksQuorum(results.quorum);

    const sheets: SheetSpec[] = [
      {
        name: 'Results',
        header: ['Ballot', 'Majority', 'Option', 'Weight', '% of valid', '% of total', 'Outcome'],
        rows: results.ballots.flatMap((ballot) => [
          ...ballot.options.map((option) => [
            ballot.text,
            MAJORITY_LABELS[ballot.majorityType],
            option.label,
            option.weight,
            option.validPercent,
            option.rawPercent,
            hasQuorum && option.optionId === ballot.winnerOptionId
              ? WINNER_LABELS[approvalOutcome(ballot) ?? 'ELECTED']
              : '',
          ]),
          [ballot.text, '', 'Abstentions', ballot.abstainWeight, '', '', ''],
          [ballot.text, '', 'Absent', ballot.absentWeight, '', '', ''],
          [ballot.text, '', 'Valid votes', ballot.validWeight, '', '', ''],
        ]),
      },
      {
        name: 'Summary',
        header: ['Item', 'Value'],
        rows: [
          ['Session', session.name],
          ['Type', session.type],
          ['Voting started', session.startsAt],
          ['Voting ended', session.endsAt],
          ['Total weight', results.totalSessionWeight],
          ['Cast weight', results.castWeight],
          ['Absent weight', results.absentWeight],
          ['Abstentions count as votes cast', results.rules.excludeAbstentions ? 'no' : 'yes'],
          ['Simple majority', results.rules.simpleStrict ? 'more than 50%' : '50% or more'],
          [
            'Two-thirds majority',
            results.rules.twoThirdsInclusive ? '2/3 or more' : 'more than 2/3',
          ],
        ],
      },
    ];
    if (results.ballots.some((ballot) => ballot.abstainVoters)) {
      sheets.push({
        name: 'Votes',
        header: ['Ballot', 'Voter', 'Choice'],
        rows: results.ballots.flatMap((ballot) => [
          ...ballot.options.flatMap((option) =>
            (option.voters ?? []).map((voter) => [ballot.text, voter, option.label]),
          ),
          ...(ballot.abstainVoters ?? []).map((voter) => [ballot.text, voter, 'Abstain']),
        ]),
      });
    }
    if (results.attendance) {
      sheets.unshift({
        name: 'Attendance',
        header: ['Seat', 'Present'],
        rows: [
          ...results.attendance.present.map((label) => [label, 'yes']),
          ...results.attendance.absent.map((label) => [label, 'no']),
        ],
      });
    }
    return { name: `${session.name} - results.xlsx`, file: await buildXlsx(sheets) };
  }

  /** Who voted and when, and who handed a seat to whom. Never contains a choice. */
  async exportVoters(id: string): Promise<{ name: string; file: Buffer }> {
    const session = await this.repo.findSession(id);
    if (!session) throw this.sessions.sessionNotFound();
    const [tickets, changes] = await Promise.all([
      this.repo.listTickets(id),
      this.repo.listHolderChanges({ ticket: { sessionId: id } }),
    ]);
    const historyOf = (ticketId: string) =>
      changes
        .filter((change) => change.ticketId === ticketId)
        .map(
          (change) =>
            `${change.changedAt.toISOString()}: ${change.previousHolderUserId ?? 'nobody'} to ` +
            `${change.newHolderUserId ?? 'nobody'} by ${change.changedByUserId}` +
            (change.reason ? ` (${change.reason})` : ''),
        )
        .join('\n');
    const file = await buildXlsx([
      {
        name: 'Voters',
        header: [
          'voterIdentifier',
          'label',
          'weight',
          'holderUserId',
          'holderName',
          'holderEmail',
          'isGuest',
          'signedInAt',
          'votedAt',
          'presentAt',
          'ipAddress',
          'userAgent',
          'reassignments',
        ],
        rows: tickets.map((ticket) => [
          ticket.voterIdentifier,
          ticket.label,
          ticket.weight,
          ticket.holderUserId,
          holderName(ticket),
          ticket.holderEmail,
          ticket.isGuest,
          ticket.signedInAt,
          ticket.votedAt,
          ticket.presentAt,
          ticket.ipAddress,
          ticket.userAgent,
          historyOf(ticket.id),
        ]),
      },
    ]);
    return { name: `${session.name} - voters.xlsx`, file };
  }
}

function assertKnownSeats(tickets: readonly TicketRow[], seatIds: readonly string[]): void {
  const known = new Set(tickets.map((ticket) => ticket.id));
  if (seatIds.some((seatId) => !known.has(seatId))) {
    throw badRequest('UNKNOWN_SEAT', 'The list contains a seat that is not in this session');
  }
}

/** Assumes that `toOptionTotals` has already checked the ballots. */
function toSeatChoices(
  ballots: readonly BallotRow[],
  counts: ImmediateResultsInput['ballotCounts'],
  tickets: readonly TicketRow[],
): Array<Omit<PublicChoice, 'weight'>> {
  const labels = new Map(tickets.map((ticket) => [ticket.id, ticket.label]));
  return counts.flatMap(({ ballotId, seatChoices = {} }) => {
    const ballot = ballots.find((candidate) => candidate.id === ballotId);
    return Object.entries(seatChoices).map(([ticketId, choice]) => {
      const option = ballot?.options.find((candidate) =>
        choice === null ? candidate.isAbstain : candidate.id === choice && !candidate.isAbstain,
      );
      if (!option) {
        throw badRequest('INVALID_COUNTS', `"${ballot?.text}" does not have one of these options`);
      }
      return {
        ballotId,
        ticketId,
        optionId: option.id,
        voterLabelSnapshot: labels.get(ticketId) ?? '',
      };
    });
  });
}

function toOptionTotals(
  ballots: readonly BallotRow[],
  counts: ImmediateResultsInput['ballotCounts'],
  maxWeight: number,
): OptionTotal[] {
  const byBallot = new Map(counts.map((count) => [count.ballotId, count]));
  const known = new Set(ballots.map((ballot) => ballot.id));
  if (byBallot.size !== counts.length || counts.some((count) => !known.has(count.ballotId))) {
    throw badRequest('INVALID_COUNTS', 'The counts do not match the ballots of this session');
  }
  return ballots.flatMap((ballot) => {
    const count = byBallot.get(ballot.id);
    // Recorded per seat: the choices themselves are the result.
    if (count?.seatChoices) return [];
    const options = ballot.options.filter((option) => !option.isAbstain);
    const optionIds = new Set(options.map((option) => option.id));
    if (Object.keys(count?.optionWeights ?? {}).some((optionId) => !optionIds.has(optionId))) {
      throw badRequest('INVALID_COUNTS', `"${ballot.text}" does not have one of these options`);
    }
    const totals = ballot.options.map((option) => ({
      ballotId: ballot.id,
      optionId: option.id,
      totalWeight: BigInt(
        option.isAbstain ? (count?.abstainWeight ?? 0) : (count?.optionWeights[option.id] ?? 0),
      ),
    }));
    if (totals.reduce((sum, total) => sum + total.totalWeight, 0n) > BigInt(maxWeight)) {
      throw badRequest(
        'INVALID_COUNTS',
        `The counts for "${ballot.text}" are higher than the ${maxWeight} votes of the seats that took part`,
      );
    }
    return totals;
  });
}

/** Few, because everybody shares ten database connections and members may be voting. */
const BADGE_BATCH_SIZE = 3;

async function runInBatches<T>(items: readonly T[], fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += BADGE_BATCH_SIZE) {
    await Promise.all(items.slice(i, i + BADGE_BATCH_SIZE).map(fn));
  }
}
