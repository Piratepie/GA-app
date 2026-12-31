import type {
  BallotChoice,
  GuestVotingSessionDto,
  PendingVotesDto,
  VoteReceiptDto,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { AppError, badRequest, conflict, forbidden } from '../../core/errors.js';
import type { VotingBallot, VotingSession } from '../../generated/prisma/client.js';
import { alreadyVoted, sessionNotFound, ticketNotFound } from './errors.js';
import { choiceOf, sessionStatus, toBallotDto } from './mappers.js';
import type { VotingNews } from './news.js';
import { blockIn, isByRollCall, seatsOf, totalWeight } from './quorum.js';
import type { Choice, Tx, VotingRepository } from './repository.js';
import { assertFormSession } from './service.js';

export interface VoteRequest {
  sessionId: string;
  ticketId: string;
  /** `null` for guests, who were already identified by their one-time code. */
  holderUserId: string | null;
  idempotencyKey: string;
  choices: readonly BallotChoice[];
  ipAddress: string | null;
  userAgent: string | null;
}

const MAX_USER_AGENT_LENGTH = 300;

/**
 * Turns the submitted choices into one stored option per ballot, in ballot order. Error messages
 * name the ballot only, so that a choice can never end up in a log through an error.
 */
function resolveChoices(
  ballots: readonly VotingBallot[],
  choices: readonly BallotChoice[],
): Choice[] {
  const byBallot = new Map(choices.map((choice) => [choice.ballotId, choice.optionId]));
  if (byBallot.size !== choices.length || choices.length !== ballots.length) {
    throw badRequest('INVALID_BALLOT', 'Answer every ballot exactly once');
  }
  return ballots.map((ballot) => {
    const optionId = byBallot.get(ballot.id);
    if (optionId === undefined) {
      throw badRequest('INVALID_BALLOT', 'Answer every ballot exactly once');
    }
    const choice = choiceOf(ballot, optionId);
    if (choice === undefined) {
      throw badRequest('INVALID_BALLOT', 'The chosen option does not belong to this ballot');
    }
    return { ballotId: ballot.id, choice };
  });
}

export class VoteService {
  constructor(
    private readonly repo: VotingRepository,
    private readonly news: VotingNews,
  ) {}

  async pending(userId: string): Promise<PendingVotesDto> {
    const grouped = new Map<string, PendingVotesDto['sessions'][number]>();
    for (const { session, presentAt, ...ticket } of await this.repo.pendingTickets(
      userId,
      new Date(),
    )) {
      if (!session || (isByRollCall(session) && !presentAt)) continue;
      const entry = grouped.get(session.id) ?? {
        sessionId: session.id,
        name: session.name,
        endsAt: iso(session.endsAt) ?? '',
        tickets: [],
      };
      entry.tickets.push({ ...ticket, votedAt: null });
      grouped.set(session.id, entry);
    }
    return { sessions: [...grouped.values()] };
  }

  async submit(request: VoteRequest): Promise<VoteReceiptDto> {
    let votedAt: Date;
    try {
      votedAt = await this.repo.transaction((tx) => this.recordVote(tx, request));
    } catch (err) {
      if (err instanceof AppError) throw err;
      // Database errors can quote statement parameters, which would put a secret vote in the logs.
      throw new Error('Vote could not be stored');
    }
    const ticket = await this.repo.findTicket({ sessionId: request.sessionId }, request.ticketId);
    if (ticket) this.news.ticketChanged(request.sessionId, ticket);
    return { recorded: true, votedAt: votedAt.toISOString() };
  }

  private async recordVote(tx: Tx, request: VoteRequest): Promise<Date> {
    const session = await this.repo.lockShared(tx, request.sessionId);
    if (!session) throw sessionNotFound();
    assertFormSession(session);

    const previous = await this.findPreviousVote(tx, request);
    if (previous) return previous;

    const now = new Date();
    this.assertOpen(session, now);
    const choices = resolveChoices(
      await this.repo.listBallots(request.sessionId, tx),
      request.choices,
    );

    const { sessionId, ticketId, holderUserId, idempotencyKey } = request;
    const claimed = await this.repo.claimTicket(tx, {
      sessionId,
      ticketId,
      holderUserId,
      idempotencyKey,
      mustBePresent: isByRollCall(session),
      ipAddress: request.ipAddress,
      userAgent: request.userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
      now,
    });
    if (!claimed) {
      // Lost a race: another request used this seat, or it was reassigned a moment ago.
      const concurrent = await this.findPreviousVote(tx, request);
      if (concurrent) return concurrent;
      const seat = await this.repo.findTicketRaw(ticketId, tx);
      if (seat && blockIn(session, seat) === 'NOT_PRESENT') {
        throw forbidden('NOT_PRESENT', 'This seat was not present at the last roll call');
      }
      throw this.notHolder();
    }
    // Only one of the two: a secret vote must never leave a row that names the seat
    if (session.type === 'FORM_PUBLIC') {
      const ticket = { id: ticketId, weight: claimed.weight };
      await this.repo.insertPublicVotes(tx, sessionId, ticket, choices);
    } else {
      await this.repo.addToTotals(tx, sessionId, choices, claimed.weight);
    }
    return now;
  }

  /** Returns the original time for a retry with the same key; throws when the seat is used up. */
  private async findPreviousVote(tx: Tx, request: VoteRequest): Promise<Date | null> {
    const ticket = await this.repo.findTicketRaw(request.ticketId, tx);
    if (!ticket || ticket.sessionId !== request.sessionId) throw ticketNotFound();
    if (request.holderUserId !== null && ticket.holderUserId !== request.holderUserId) {
      throw this.notHolder();
    }
    if (!ticket.votedAt) return null;
    if (ticket.idempotencyKey === request.idempotencyKey) return ticket.votedAt;
    throw alreadyVoted();
  }

  private assertOpen(session: VotingSession, now: Date): void {
    const status = sessionStatus(session, now);
    if (status === 'OPEN') return;
    if (status === 'ENDED' || status === 'PUBLISHED') {
      throw conflict('VOTING_CLOSED', 'Voting has ended');
    }
    throw conflict('VOTING_NOT_STARTED', 'Voting has not started yet');
  }

  private notHolder() {
    return forbidden('NOT_SEAT_HOLDER', 'You do not hold this voting seat');
  }

  // --- Guests ----------------------------------------------------------------------------------

  async guestView(sessionId: string, ticketId: string): Promise<GuestVotingSessionDto> {
    const [session, ballots] = await Promise.all([
      this.repo.findSession(sessionId),
      this.repo.listBallots(sessionId),
    ]);
    if (!session) throw sessionNotFound();
    const now = new Date();
    const status = sessionStatus(session, now);
    let ticket = await this.repo.findTicket({ sessionId }, ticketId);
    if (!ticket) throw ticketNotFound();
    const blockedBy = blockIn(session, ticket);
    if (status === 'OPEN' && !blockedBy && (await this.repo.markGuestSignedIn(ticketId, now))) {
      ticket = { ...ticket, signedInAt: now };
      this.news.ticketChanged(sessionId, ticket);
    }
    return {
      sessionId,
      name: session.name,
      description: session.description,
      type: session.type,
      status,
      endsAt: iso(session.endsAt),
      timezone: session.timezone,
      ticketId,
      seatLabel: ticket.label,
      weight: ticket.weight,
      totalWeight: totalWeight(await seatsOf(this.repo, session)),
      isWeighted: session.isWeighted,
      votedAt: iso(ticket.votedAt),
      blockedBy,
      ballots: ballots.map(toBallotDto),
    };
  }
}
