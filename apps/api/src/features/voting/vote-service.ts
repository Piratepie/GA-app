import type {
  BallotChoice,
  GuestVotingSessionDto,
  PendingVotesDto,
  VoteReceiptDto,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { AppError, badRequest, conflict, forbidden } from '../../core/errors.js';
import type { VotingSession } from '../../generated/prisma/client.js';
import { sessionStatus, toBallotDto } from './mappers.js';
import type { BallotRow, Tx, VotingRepository } from './repository.js';
import { assertFormSession, type VotingSessionsService } from './service.js';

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
  ballots: readonly BallotRow[],
  choices: readonly BallotChoice[],
): Array<{ ballotId: string; optionId: string }> {
  const byBallot = new Map(choices.map((choice) => [choice.ballotId, choice.optionId]));
  if (byBallot.size !== choices.length || choices.length !== ballots.length) {
    throw badRequest('INVALID_BALLOT', 'Answer every ballot exactly once');
  }
  return ballots.map((ballot) => {
    if (!byBallot.has(ballot.id)) {
      throw badRequest('INVALID_BALLOT', 'Answer every ballot exactly once');
    }
    const optionId = byBallot.get(ballot.id) ?? null;
    const option = ballot.options.find((candidate) =>
      optionId === null ? candidate.isAbstain : !candidate.isAbstain && candidate.id === optionId,
    );
    if (!option) {
      throw badRequest('INVALID_BALLOT', 'The chosen option does not belong to this ballot');
    }
    return { ballotId: ballot.id, optionId: option.id };
  });
}

export class VoteService {
  constructor(
    private readonly repo: VotingRepository,
    private readonly sessions: VotingSessionsService,
  ) {}

  async pending(userId: string): Promise<PendingVotesDto> {
    const grouped = new Map<string, PendingVotesDto['sessions'][number]>();
    for (const { session, ...ticket } of await this.repo.pendingTickets(userId, new Date())) {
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
    const ticket = await this.repo.findTicket(request.sessionId, request.ticketId);
    if (ticket) this.sessions.publishTicket(request.sessionId, ticket);
    return { recorded: true, votedAt: votedAt.toISOString() };
  }

  private async recordVote(tx: Tx, request: VoteRequest): Promise<Date> {
    const session = await this.repo.lockSessionForVote(tx, request.sessionId);
    if (!session) throw this.sessions.sessionNotFound();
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
      ipAddress: request.ipAddress,
      userAgent: request.userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
      now,
    });
    if (!claimed) {
      // Lost a race: another request used this seat, or it was reassigned a moment ago.
      const concurrent = await this.findPreviousVote(tx, request);
      if (concurrent) return concurrent;
      throw this.notHolder();
    }
    await this.repo.addToTotals(tx, sessionId, choices, claimed.weight);
    if (session.type === 'FORM_PUBLIC') {
      await this.repo.insertPublicChoices(
        tx,
        sessionId,
        { id: ticketId, label: claimed.label },
        choices,
      );
    }
    return now;
  }

  /** Returns the original time for a retry with the same key; throws when the seat is used up. */
  private async findPreviousVote(tx: Tx, request: VoteRequest): Promise<Date | null> {
    const ticket = await this.repo.findTicketRaw(request.ticketId, tx);
    if (!ticket || ticket.sessionId !== request.sessionId) throw this.sessions.ticketNotFound();
    if (request.holderUserId !== null && ticket.holderUserId !== request.holderUserId) {
      throw this.notHolder();
    }
    if (!ticket.votedAt) return null;
    if (ticket.idempotencyKey === request.idempotencyKey) return ticket.votedAt;
    throw this.sessions.alreadyVoted();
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
    if (!session) throw this.sessions.sessionNotFound();
    const now = new Date();
    const status = sessionStatus(session, now);
    if (status === 'OPEN' && (await this.repo.markGuestSignedIn(ticketId, now))) {
      const signedIn = await this.repo.findTicket(sessionId, ticketId);
      if (signedIn) this.sessions.publishTicket(sessionId, signedIn);
    }
    const ticket = await this.repo.findTicket(sessionId, ticketId);
    if (!ticket) throw this.sessions.ticketNotFound();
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
      isWeighted: session.isWeighted,
      votedAt: iso(ticket.votedAt),
      ballots: ballots.map(toBallotDto),
    };
  }
}
