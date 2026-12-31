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
import { describeMajority } from '../../core/majority.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import { buildXlsx, type SheetSpec } from '../../core/spreadsheet.js';
import { Prisma, type VotingBallot, type VotingSession } from '../../generated/prisma/client.js';
import { alreadyVoted, sessionNotFound, ticketNotFound } from './errors.js';
import {
  choiceOf,
  holderName,
  isFormSession,
  optionIdOf,
  sessionStatus,
  toTicketDto,
} from './mappers.js';
import type { VotingNews } from './news.js';
import { findQuorum, isByRollCall, seatsOf, totalWeight } from './quorum.js';
import type { Choice, TicketRow, Tx, VotingRepository } from './repository.js';
import { loadResults } from './results-loader.js';
import { issueQrCode, verifyCheckIn } from './roll-call-qr.js';
import { type Actor, mayCheckVotes, type VotingSessionsService } from './service.js';
import { weightCells } from './voter-roll.js';

/** Few enough that nobody can guess the number on the screen. */
const MAX_CHECK_IN_TRIES = 5;
const CHECK_IN_WINDOW_MS = 60_000;

const CHECK_IN_ERRORS = {
  INVALID_QR_TOKEN: 'This QR code has expired. Scan the current one.',
  CHECK_IN_NUMBER_TOO_EARLY: 'Type the number that comes after the QR code you scanned.',
  WRONG_CHECK_IN_NUMBER: 'This number is not on the screen now.',
} as const;

const WINNER_LABELS = {
  ADOPTED: 'Adopted',
  REJECTED: 'Rejected',
  ELECTED: 'Elected',
} as const;

export class VotingResultsService {
  private readonly checkInTries = new FixedWindowLimiter(MAX_CHECK_IN_TRIES, CHECK_IN_WINDOW_MS);

  constructor(
    private readonly repo: VotingRepository,
    private readonly sessions: VotingSessionsService,
    private readonly news: VotingNews,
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
    if (!session) throw sessionNotFound();
    return findQuorum(this.repo, session);
  }

  private assertMayReadResults(session: VotingSession, actor: Actor): void {
    if (session.resultsPublished) return;
    if (!mayCheckVotes(actor)) {
      throw forbidden('RESULTS_NOT_PUBLISHED', 'The results have not been published yet');
    }
    // Not even an administrator may see how an open vote is going. Of a show of hands and a roll
    // call they see what was written down so far.
    if (isFormSession(session) && sessionStatus(session, new Date()) === 'OPEN') {
      throw conflict('SESSION_ACTIVE', 'Results are available once voting has ended');
    }
  }

  async publish(id: string, actor: Actor): Promise<VotingSessionDto> {
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      if (session.resultsPublished) return;
      this.assertHeld(session);
      if (isFormSession(session) && sessionStatus(session, new Date()) === 'OPEN') {
        throw conflict('SESSION_ACTIVE', 'Stop the voting before publishing the results');
      }
      await this.markPublished(tx, session);
    });
    await this.awardBadges(id);
    await this.news.sessionChanged(id);
    return this.sessions.getDetail(id, actor);
  }

  private assertHeld(session: VotingSession): void {
    if (!session.startsAt) {
      throw conflict('VOTING_NOT_STARTED', 'Open it first');
    }
  }

  private async markPublished(tx: Tx, session: VotingSession): Promise<void> {
    const now = new Date();
    await this.repo.updateSession(
      session.id,
      {
        resultsPublished: true,
        // A form vote already has its end, and the quorum of the moment it started.
        ...(isFormSession(session)
          ? {}
          : {
              endsAt: now,
              appliedQuorum: (await findQuorum(this.repo, session, tx)) ?? Prisma.DbNull,
            }),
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
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      if (session.type !== 'IMMEDIATE') {
        throw badRequest('WRONG_SESSION_TYPE', 'Only immediate sessions accept manual counts');
      }
      this.assertHeld(session);
      this.assertNotPublished(session);
      const seatsWithChoice = input.ballotCounts.flatMap((count) =>
        Object.keys(count.seatChoices ?? {}),
      );
      // Whoever voted on something took part, also when their box was not ticked.
      const participants = [...new Set([...input.participantSeatIds, ...seatsWithChoice])];
      const tickets = await this.repo.listTickets({ sessionId: id }, {}, tx);
      assertKnownSeats(tickets, participants);
      const ballots = await this.repo.listBallots(id, tx);
      // Statutes 33.8(a): not more votes than of the seats that took part, when those were ticked.
      const counted = new Set(input.participantSeatIds.length > 0 ? participants : []);
      const maxWeight = tickets
        .filter((ticket) => counted.size === 0 || counted.has(ticket.id))
        .reduce((sum, ticket) => sum + ticket.weight, 0);
      await this.repo.replaceVotes(tx, id, [
        ...toTotals(ballots, input.ballotCounts, maxWeight),
        ...toSeatVotes(ballots, input.ballotCounts, tickets),
      ]);
      await this.repo.setPresentSeats(tx, id, participants, new Date());
      if (input.publish) await this.markPublished(tx, session);
    });
    if (input.publish) await this.awardBadges(id);
    await this.news.sessionChanged(id);
    return this.getResults(id, actor);
  }

  // --- Roll call -------------------------------------------------------------------------------

  async qrToken(id: string): Promise<RollCallQrTokenDto> {
    const session = await this.repo.findSession(id);
    if (!session) throw sessionNotFound();
    const secret = this.requireRollCallSecret(session);
    this.assertHeld(session);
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
    this.assertHeld(session);
    this.assertNotPublished(session);
    if (!this.checkInTries.hit(`${id}:${actor.id}`)) {
      throw tooManyRequests('TOO_MANY_CHECK_INS', 'Too many attempts. Wait a minute.');
    }
    const outcome = verifyCheckIn(secret, id, input, new Date());
    if (outcome !== 'OK') throw badRequest(outcome, CHECK_IN_ERRORS[outcome]);
    await this.changePresence(id, (tx) =>
      this.repo.markPresent(tx, { sessionId: id, holderUserId: actor.id }, new Date()),
    );
    const seats = await this.repo.listTickets({ sessionId: id }, { holderUserId: actor.id });
    const first = seats.find((seat) => seat.presentAt)?.presentAt;
    if (!first) throw forbidden('NOT_SEAT_HOLDER', 'You do not hold a seat in this roll call');
    for (const seat of seats) this.news.ticketChanged(id, seat);
    await this.badges.awardIfEligible(actor.id, 'PRESENT');
    return { presentAt: first.toISOString(), seats: seats.map((seat) => seat.label) };
  }

  async setPresence(
    id: string,
    ticketId: string,
    present: boolean,
    actor: Actor,
  ): Promise<VotingTicketDto> {
    const session = await this.repo.findSession(id);
    if (session && isFormSession(session)) {
      return this.setPresenceInVote(id, ticketId, present, actor);
    }
    await this.changePresence(id, (tx) =>
      this.repo.markPresent(tx, { sessionId: id, id: ticketId }, present ? new Date() : null),
    );
    const ticket = await this.repo.findTicket({ sessionId: id }, ticketId);
    if (!ticket) throw ticketNotFound();
    this.news.ticketChanged(id, ticket);
    return toTicketDto(ticket, actor.id);
  }

  /** For somebody who comes in while a vote is open and its roll call is already over. */
  private async setPresenceInVote(
    id: string,
    ticketId: string,
    present: boolean,
    actor: Actor,
  ): Promise<VotingTicketDto> {
    const presentAt = present ? new Date() : null;
    const { session, ticket } = await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      if (sessionStatus(session, new Date()) !== 'OPEN') {
        throw conflict('SESSION_NOT_ACTIVE', 'Voting is not open');
      }
      if (!isByRollCall(session)) {
        throw conflict('NO_ROLL_CALL', 'No roll call decides who can vote here');
      }
      const ticket = await this.repo.findTicket({ sessionId: id }, ticketId, tx);
      if (!ticket) throw ticketNotFound();
      if (ticket.votedAt) throw alreadyVoted();
      await this.repo.markPresent(tx, { sessionId: id, id: ticketId }, presentAt);
      return { session, ticket: { ...ticket, presentAt } };
    });
    await this.news.presenceChanged(session, [ticket]);
    return toTicketDto(ticket, actor.id, true);
  }

  async saveRollCall(
    id: string,
    input: { presentSeatIds?: string[]; publish: boolean },
    actor: Actor,
  ): Promise<VotingResultsDto> {
    await this.changePresence(id, async (tx, session) => {
      if (input.presentSeatIds) {
        assertKnownSeats(
          await this.repo.listTickets({ sessionId: id }, {}, tx),
          input.presentSeatIds,
        );
        await this.repo.setPresentSeats(tx, id, input.presentSeatIds, new Date());
      }
      if (input.publish) await this.markPublished(tx, session);
    });
    if (input.publish) await this.awardBadges(id);
    await this.news.sessionChanged(id);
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
      const team = await this.repo.listScrutineers();
      await runInBatches(team, (userId) =>
        this.badges.awardIfEligible(userId, 'SCRUTINEER', 'MASTER_COUNTER'),
      );
      return;
    }
    const seats = await this.repo.listTickets({ sessionId: id });
    const present = [
      ...new Set(seats.flatMap((seat) => (seat.presentAt && seat.holderUserId) || [])),
    ];
    await runInBatches(present, (userId) => this.badges.awardIfEligible(userId, 'PRESENT'));
  }

  /** A change also counts in the open votes that use this roll call, for seats that did not vote. */
  private async changePresence(
    id: string,
    fn: (tx: Tx, session: VotingSession) => Promise<void>,
  ): Promise<void> {
    const changed = await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      if (session.type !== 'ROLL_CALL') throw this.notARollCall();
      this.assertHeld(session);
      this.assertNotPublished(session);
      const votes = await this.repo.lockVotesOf(tx, id, new Date());
      const before = votes.length > 0 ? await this.repo.listTickets({ sessionId: id }, {}, tx) : [];
      await fn(tx, session);
      if (votes.length === 0) return [];
      const wasPresent = new Map(before.map((seat) => [seat.id, seat.presentAt !== null]));
      const seats = (await this.repo.listTickets({ sessionId: id }, {}, tx)).filter(
        (seat) => wasPresent.get(seat.id) !== (seat.presentAt !== null),
      );
      for (const vote of votes) {
        for (const { voterIdentifier, presentAt } of seats) {
          await this.repo.markPresent(
            tx,
            { sessionId: vote.id, voterIdentifier, votedAt: null },
            presentAt,
          );
        }
      }
      return votes.map((vote) => ({ vote, codes: seats.map((seat) => seat.voterIdentifier) }));
    });
    for (const { vote, codes } of changed) {
      const tickets = await this.repo.listTickets(
        { sessionId: vote.id },
        { voterIdentifier: { in: codes }, votedAt: null },
      );
      await this.news.presenceChanged(vote, tickets);
    }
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
        header: [
          'Ballot',
          'Majority',
          'Option',
          'Weight',
          '% of votes that count',
          '% of total',
          'Outcome',
        ],
        rows: results.ballots.flatMap((ballot) => [
          ...ballot.options.map((option) => [
            ballot.text,
            `${ballot.majority.name}: ${describeMajority(ballot.majority)}`,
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
    if (!session) throw sessionNotFound();
    const [tickets, changes] = await Promise.all([
      seatsOf(this.repo, session),
      this.repo.listHolderChanges({
        ticket: session.eventId ? { eventId: session.eventId } : { sessionId: id },
        // The list goes on after this vote, and later changes are not part of it
        ...(session.endsAt ? { changedAt: { lte: session.endsAt } } : {}),
      }),
    ]);
    const historyOf = (voterIdentifier: string) =>
      changes
        .filter((change) => change.ticket.voterIdentifier === voterIdentifier)
        .map(
          (change) =>
            `${change.changedAt.toISOString()}: ${change.previousHolderUserId ?? 'nobody'} to ` +
            `${change.newHolderUserId ?? 'nobody'} by ${change.changedByUserId}` +
            (change.reason ? ` (${change.reason})` : ''),
        )
        .join('\n');
    const total = totalWeight(tickets);
    const file = await buildXlsx([
      {
        name: 'Voters',
        header: [
          'voterIdentifier',
          'label',
          'weight',
          'weightPercentage',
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
        rows: tickets.map((ticket, index) => [
          ticket.voterIdentifier,
          ticket.label,
          ...weightCells(ticket.weight, index + 2, total),
          ticket.holderUserId,
          holderName(ticket),
          ticket.holderEmail,
          ticket.isGuest,
          ticket.signedInAt,
          ticket.votedAt,
          ticket.presentAt,
          ticket.ipAddress,
          ticket.userAgent,
          historyOf(ticket.voterIdentifier),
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

type WrittenVote = Choice & { ticketId: string | null; weight: bigint };

/** Assumes that `toTotals` has already checked the ballots. */
function toSeatVotes(
  ballots: readonly VotingBallot[],
  counts: ImmediateResultsInput['ballotCounts'],
  tickets: readonly TicketRow[],
): WrittenVote[] {
  const weights = new Map(tickets.map((ticket) => [ticket.id, ticket.weight]));
  return counts.flatMap(({ ballotId, seatChoices = {} }) => {
    const ballot = ballots.find((candidate) => candidate.id === ballotId);
    return Object.entries(seatChoices).map(([ticketId, optionId]) => {
      const choice = ballot && choiceOf(ballot, optionId);
      if (choice === undefined) {
        throw badRequest('INVALID_COUNTS', `"${ballot?.text}" does not have one of these options`);
      }
      return { ballotId, choice, ticketId, weight: BigInt(weights.get(ticketId) ?? 0) };
    });
  });
}

function toTotals(
  ballots: readonly VotingBallot[],
  counts: ImmediateResultsInput['ballotCounts'],
  maxWeight: number,
): WrittenVote[] {
  const byBallot = new Map(counts.map((count) => [count.ballotId, count]));
  const known = new Set(ballots.map((ballot) => ballot.id));
  if (byBallot.size !== counts.length || counts.some((count) => !known.has(count.ballotId))) {
    throw badRequest('INVALID_COUNTS', 'The counts do not match the ballots of this session');
  }
  return ballots.flatMap((ballot) => {
    const count = byBallot.get(ballot.id);
    // Recorded per seat: the choices themselves are the result.
    if (count?.seatChoices) return [];
    const { optionWeights = {}, abstainWeight = 0 } = count ?? {};
    if (Object.keys(optionWeights).some((id) => choiceOf(ballot, id) === undefined)) {
      throw badRequest('INVALID_COUNTS', `"${ballot.text}" does not have one of these options`);
    }
    const weights: Array<[number | null, number]> = [
      ...ballot.options.map((_, choice): [number, number] => [
        choice,
        optionWeights[optionIdOf(ballot.id, choice)] ?? 0,
      ]),
      [null, abstainWeight],
    ];
    if (weights.reduce((sum, [, weight]) => sum + BigInt(weight), 0n) > BigInt(maxWeight)) {
      throw badRequest(
        'INVALID_COUNTS',
        `The counts for "${ballot.text}" are higher than the ${maxWeight} votes of the seats that took part`,
      );
    }
    return weights.map(([choice, weight]) => ({
      ballotId: ballot.id,
      choice,
      ticketId: null,
      weight: BigInt(weight),
    }));
  });
}

/** Few, because everybody shares ten database connections and members may be voting. */
const BADGE_BATCH_SIZE = 3;

async function runInBatches<T>(items: readonly T[], fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += BADGE_BATCH_SIZE) {
    await Promise.all(items.slice(i, i + BADGE_BATCH_SIZE).map(fn));
  }
}
