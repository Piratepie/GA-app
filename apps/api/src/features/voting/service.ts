import crypto from 'node:crypto';
import {
  type BallotInput,
  type CreateVotingSessionInput,
  type EarlyEndDto,
  findOwnOrganisation,
  type GuestCodeDto,
  MAJORITIES,
  MIN_SESSION_DURATION_MINUTES,
  type StartVotingSessionInput,
  type UpdateVotingSessionInput,
  type VotingSessionDto,
  type VotingSessionSummaryDto,
} from '@ga-app/shared';
import { badRequest, conflict } from '../../core/errors.js';
import { type CurrentUser, sha256Hex } from '../../core/permissions/index.js';
import { Prisma, type VotingSession } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { alreadyVoted, sessionNotFound, ticketNotFound } from './errors.js';
import {
  holderName,
  isFormSession,
  isVisibleToMembers,
  sessionStatus,
  toBallotDto,
  toSummaryDto,
  toTicketDto,
} from './mappers.js';
import type { VotingNews } from './news.js';
import { blockIn, findQuorum, isByRollCall, seatsOf, totalWeight, votersOf } from './quorum.js';
import { NO_PLAN, type Tx, type VotingRepository } from './repository.js';
import { createQrSecret } from './roll-call-qr.js';
import { withoutVote } from './seat-list-service.js';
import { assertMayHoldSeats, holdersOf } from './seat-rules.js';
import { eraseVoteTrails } from './vote-trails.js';

export type Actor = Pick<CurrentUser, 'id' | 'permissions' | 'sectionCode' | 'country'>;

/** Whoever manages or checks votes also sees drafts, all seats, and results before publication. */
export const mayCheckVotes = (actor: Pick<Actor, 'permissions'>): boolean =>
  actor.permissions.has('voting.view');

export function assertFormSession(session: VotingSession): void {
  if (!isFormSession(session)) {
    throw conflict('WRONG_SESSION_TYPE', 'This action is not available for this type of session');
  }
}

/** Its votes would otherwise be lost, or go on without anybody seeing it. */
const isVotingNow = (session: VotingSession): boolean =>
  isFormSession(session) && sessionStatus(session, new Date()) === 'OPEN';

interface OpeningChoices {
  /** Null for a roll call and a show of hands, which end when their result is published. */
  endsAt: Date | null;
  timezone?: string | undefined;
  sendOpenEmail: boolean;
  /** How much shorter than the minimum it may be, for the time between choosing and opening. */
  delayMs: number;
}

function endOfVoting(
  session: VotingSession,
  { minutes, endsAt }: StartVotingSessionInput,
  now: Date,
): Date | null {
  if (!isFormSession(session)) return null;
  if (minutes === undefined && !endsAt) {
    throw badRequest('END_REQUIRED', 'Choose how long people can vote');
  }
  return minutes === undefined
    ? new Date(endsAt ?? now)
    : new Date(now.getTime() + minutes * 60_000);
}

const hasVoteTrail = (session: VotingSession | null): boolean =>
  session?.type === 'FORM_SECRET' && session.startsAt !== null && session.trailErasedAt === null;

export class VotingSessionsService {
  constructor(
    private readonly repo: VotingRepository,
    private readonly news: VotingNews,
    private readonly deps: Pick<AppDeps, 'env' | 'mail' | 'logger' | 'notifier' | 'prisma'>,
  ) {}

  // --- Reading ---------------------------------------------------------------------------------

  async list(
    actor: Actor,
    filter: { archived: boolean; eventId?: string },
  ): Promise<VotingSessionSummaryDto[]> {
    const now = new Date();
    const rows = await this.repo.listSessions({
      ...(mayCheckVotes(actor) ? {} : { publishedSince: { lte: now } }),
      archivedAt: filter.archived ? { not: null } : null,
      ...(filter.eventId ? { eventId: filter.eventId } : {}),
    });
    return rows.map((row) => toSummaryDto(row, row._count.ballots, now));
  }

  /** Loads a session the actor may see; drafts look like they do not exist to everyone else. */
  async requireVisible(id: string, actor: Actor): Promise<VotingSession> {
    const session = await this.repo.findSession(id);
    if (!session || (!mayCheckVotes(actor) && !isVisibleToMembers(session, new Date()))) {
      throw sessionNotFound();
    }
    return session;
  }

  async getDetail(id: string, actor: Actor): Promise<VotingSessionDto> {
    const session = await this.requireVisible(id, actor);
    const now = new Date();
    if (sessionStatus(session, now) === 'OPEN') {
      for (const ticket of await this.repo.markSignedIn(id, actor.id, now, {
        onlyPresent: isByRollCall(session),
      })) {
        this.news.ticketChanged(id, ticket);
      }
    }
    const [ballots, voters] = await Promise.all([
      this.repo.listBallots(id),
      votersOf(this.repo, session),
    ]);
    const own = voters.seats.filter((ticket) => ticket.holderUserId === actor.id);
    const shown = mayCheckVotes(actor) ? voters.seats : own;
    const hasEnded = ['ENDED', 'PUBLISHED'].includes(sessionStatus(session, now));
    return {
      ...toSummaryDto(session, ballots.length, now),
      ballots: ballots.map(toBallotDto),
      tickets: shown.map((ticket) => toTicketDto(ticket, actor.id, voters.isByRollCall)),
      totalWeight: totalWeight(voters.seats),
      countryVoter: own.length > 0 || hasEnded ? null : await this.countryVoter(session, actor),
    };
  }

  /** Several people represent a National Organisation, and one of them votes (Statutes 34.1). */
  private async countryVoter(
    session: VotingSession,
    actor: Actor,
  ): Promise<VotingSessionDto['countryVoter']> {
    const own = findOwnOrganisation(actor, await this.repo.listOrganisations());
    if (!own) return null;
    const [ticket] = await seatsOf(this.repo, session, undefined, {
      voterIdentifier: own.code,
      isGuest: false,
    });
    // Given to an e-mail address of somebody who has not signed in yet: no name, but not free
    if (!ticket || (!ticket.holder && ticket.holderEmail)) return null;
    return { seat: ticket.label, name: holderName(ticket) };
  }

  // --- Lifecycle -------------------------------------------------------------------------------

  async create(input: CreateVotingSessionInput, actor: Actor): Promise<VotingSessionDto> {
    await this.assertEventExists(input.eventId);
    const id = await this.repo.createSession({
      ...input,
      publishedSince: input.publishedSince ? new Date(input.publishedSince) : null,
      rollCallQrSecret: input.type === 'ROLL_CALL' ? createQrSecret() : null,
    });
    return this.getDetail(id, actor);
  }

  async update(
    id: string,
    { publishedSince, ...plain }: UpdateVotingSessionInput,
    actor: Actor,
  ): Promise<VotingSessionDto> {
    if (plain.eventId !== undefined) await this.assertEventExists(plain.eventId);
    await this.editSetup(id, async (tx, session) => {
      if (plain.eventId !== undefined && plain.eventId !== session.eventId) {
        await this.changeEvent(tx, session, plain.eventId);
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
    });
    return this.getDetail(id, actor);
  }

  /** The seats of a vote without an event become the list of its event, if that has none yet. */
  private async changeEvent(tx: Tx, session: VotingSession, eventId: string | null): Promise<void> {
    if (eventId === null) return this.repo.copyEventSeats(tx, session);
    if (session.eventId !== null) return;
    await this.repo.lockEvent(tx, eventId);
    const own = holdersOf(await this.repo.listTickets({ sessionId: session.id }, {}, tx));
    if ((await this.repo.listTickets({ eventId }, {}, tx)).length > 0) {
      await this.repo.deleteSeats(tx, { sessionId: session.id });
    } else {
      await assertMayHoldSeats(tx, true, own);
      await this.repo.moveSeats(tx, session.id, eventId);
    }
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
      await this.saveBallots(tx, id, ballots);
    });
    return this.getDetail(id, actor);
  }

  /** Copies the chosen majority into each ballot, so that a vote keeps the rule it was made with. */
  private async saveBallots(tx: Tx, id: string, ballots: readonly BallotInput[]): Promise<void> {
    const rows = ballots.map(({ majorityType, ...ballot }) => {
      const majority = MAJORITIES.find((item) => item.id === majorityType);
      if (!majority) throw badRequest('UNKNOWN_MAJORITY', 'Choose one of the majorities');
      return { ...ballot, majority };
    });
    await this.repo.replaceBallots(tx, id, rows);
  }

  async setArchived(id: string, archived: boolean, actor: Actor): Promise<VotingSessionDto> {
    await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      if (archived && isVotingNow(session)) {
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
      if (!session) throw sessionNotFound();
      if (isVotingNow(session)) {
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
    this.news.deleted(id);
  }

  async duplicate(id: string, actor: Actor): Promise<VotingSessionDto> {
    const source = await this.repo.findSession(id);
    if (!source) throw sessionNotFound();
    const [ballots, tickets] = await Promise.all([
      this.repo.listBallots(id),
      // An event already has the seats for its next vote
      source.eventId ? [] : this.repo.listTickets({ sessionId: id }),
    ]);
    const copies = ballots.map(toBallotDto).map(({ text, majority, isApproval, options }) => ({
      text,
      majority,
      isApproval,
      options: options.map((option) => option.label),
    }));
    const copyId = await this.repo.transaction(async (tx) => {
      const newId = await this.repo.createSession(
        {
          name: `${source.name} (copy)`.slice(0, 200),
          description: source.description,
          type: source.type,
          isWeighted: source.isWeighted,
          eventId: source.eventId,
          quorumRule: source.quorumRule,
          rollCallQrSecret: source.type === 'ROLL_CALL' ? createQrSecret() : null,
        },
        tx,
      );
      await this.repo.replaceBallots(tx, newId, copies);
      if (tickets.length > 0) {
        await this.repo.insertTickets(tx, { sessionId: newId }, tickets.map(withoutVote));
      }
      return newId;
    });
    return this.getDetail(copyId, actor);
  }

  async start(id: string, input: StartVotingSessionInput, actor: Actor): Promise<VotingSessionDto> {
    await this.openVoting(id, new Date(), (session, now) => ({
      ...input,
      endsAt: endOfVoting(session, input, now),
      delayMs: 5_000,
    }));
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
      if (!session) throw sessionNotFound();
      const chosen = decide(session, now);
      if (!chosen) return null;
      if (session.startsAt) {
        throw conflict('SESSION_ALREADY_STARTED', 'This session has already been started');
      }
      if (session.archivedAt) {
        throw conflict('SESSION_ARCHIVED', 'Unarchive the session before starting it');
      }
      const shortest = MIN_SESSION_DURATION_MINUTES * 60_000 - chosen.delayMs;
      if (chosen.endsAt && chosen.endsAt.getTime() < now.getTime() + shortest) {
        throw badRequest(
          'SESSION_TOO_SHORT',
          `Voting must stay open for at least ${MIN_SESSION_DURATION_MINUTES} minutes`,
        );
      }
      if (session.type !== 'ROLL_CALL' && (await this.repo.listBallots(id, tx)).length === 0) {
        throw badRequest('NO_BALLOTS', 'Add at least one ballot before starting');
      }
      if (session.eventId) {
        await this.repo.lockEvent(tx, session.eventId);
        await this.repo.copyEventSeats(tx, session);
      }
      const seats = await this.repo.listTickets({ sessionId: id }, {}, tx);
      if (seats.length === 0) {
        throw badRequest('NO_VOTERS', 'Add at least one voter before starting');
      }
      // Once more: roles change after somebody got a seat
      const holders = holdersOf(seats);
      await assertMayHoldSeats(tx, session.eventId !== null, holders);
      // The others get it at the end, because people are still coming in
      const quorum = isFormSession(session) ? await findQuorum(this.repo, session, tx) : null;
      if (quorum?.rollCallId) await this.repo.copyPresence(tx, id, quorum.rollCallId);
      await this.repo.updateSession(
        id,
        {
          startsAt: now,
          endsAt: chosen.endsAt,
          ...NO_PLAN,
          // Members see a draft from now on
          ...(isVisibleToMembers(session, now) ? {} : { publishedSince: now }),
          timezone: chosen.timezone ?? defaults?.timezone ?? 'UTC',
          appliedQuorum: quorum ?? Prisma.DbNull,
        },
        tx,
      );
      return chosen;
    });
    if (!choices) return false;

    const session = await this.repo.findSession(id);
    if (session) {
      await this.news.opened(session, {
        sendEmail: choices.sendOpenEmail,
        locale: defaults?.defaultLanguage ?? 'en',
      });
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

  /** Ends the session when every seat that can vote did; otherwise nothing changes. */
  async checkEarlyEnd(id: string, actor: Actor): Promise<EarlyEndDto> {
    // Behind the lock, so that nobody is let in between the count and the end
    const ended = await this.changeOpenSession(id, async (session, tx) => {
      const seats = await this.repo.listTickets({ sessionId: id }, {}, tx);
      const voters = seats.filter((ticket) => !blockIn(session, ticket));
      const everybodyVoted = voters.length > 0 && voters.every((ticket) => ticket.votedAt);
      return everybodyVoted ? { endsAt: new Date() } : null;
    });
    return { ...(await this.getDetail(id, actor)), ended };
  }

  /** False when `change` leaves it as it is. */
  private async changeOpenSession(
    id: string,
    change: (
      session: VotingSession,
      tx: Tx,
    ) => { endsAt: Date } | null | Promise<{ endsAt: Date } | null>,
  ): Promise<boolean> {
    const isChanged = await this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      assertFormSession(session);
      if (sessionStatus(session, new Date()) !== 'OPEN') {
        throw conflict('SESSION_NOT_ACTIVE', 'Voting is not open');
      }
      const data = await change(session, tx);
      if (data) await this.repo.updateSession(id, data, tx);
      return data !== null;
    });
    if (isChanged) await this.news.sessionChanged(id);
    return isChanged;
  }

  // --- Guests ----------------------------------------------------------------------------------

  async createGuestCode(
    id: string,
    ticketId: string,
    input: { sendEmail: boolean; email?: string },
  ): Promise<GuestCodeDto> {
    const session = await this.repo.findSession(id);
    const ticket = await this.repo.findTicket({ sessionId: id }, ticketId);
    if (!session) throw sessionNotFound();
    if (!ticket) throw ticketNotFound();
    assertFormSession(session);
    if (ticket.votedAt) throw alreadyVoted();
    if (!ticket.isGuest) {
      throw conflict('NOT_A_GUEST_SEAT', 'Only guest seats can vote with a one-time code');
    }
    const email = input.email ?? ticket.holderEmail;
    if (input.sendEmail && !email) {
      throw badRequest('EMAIL_REQUIRED', 'This seat does not have an e-mail address');
    }

    const code = crypto.randomBytes(16).toString('base64url');
    if (!(await this.repo.setGuestCode(id, ticketId, sha256Hex(code)))) throw alreadyVoted();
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
    const updated = await this.repo.findTicket({ sessionId: id }, ticketId);
    if (updated) this.news.ticketChanged(id, updated);
    return { code, voteUrl, emailSent };
  }

  // --- Helpers ---------------------------------------------------------------------------------

  /** Setup (details and ballots) is frozen as soon as voting starts or results are published. */
  private editSetup(
    id: string,
    fn: (tx: Tx, session: VotingSession) => Promise<void>,
  ): Promise<void> {
    return this.repo.withLockedSession(id, async (tx, session) => {
      if (!session) throw sessionNotFound();
      if (session.startsAt || session.resultsPublished) {
        throw conflict(
          'SESSION_LOCKED',
          'The session can no longer be changed after voting started',
        );
      }
      await fn(tx, session);
    });
  }

  private async assertEventExists(eventId: string | null): Promise<void> {
    if (eventId !== null && !(await this.repo.findEvent(eventId))) {
      throw badRequest('EVENT_NOT_FOUND', 'The selected event does not exist');
    }
  }

  webOrigin(): string {
    return this.deps.env.APP_ORIGIN.replace(/\/+$/, '');
  }
}
