import { iso } from '../../core/dates.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { VotingSession } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { isFormSession, isVisibleToMembers, sessionStatus, ticketStatus } from './mappers.js';
import { blockIn } from './quorum.js';
import type { TicketRow, VotingRepository } from './repository.js';

/** Tells open pages and people what changed. Never which option was chosen, and never a secret. */
export class VotingNews {
  constructor(
    private readonly repo: VotingRepository,
    private readonly deps: Pick<AppDeps, 'env' | 'jobs' | 'logger' | 'realtime' | 'notifier'>,
  ) {}

  ticketChanged(sessionId: string, ticket: TicketRow): void {
    this.deps.realtime.publish(realtimeChannels.votingSession(sessionId), 'ticket.updated', {
      ticketId: ticket.id,
      status: ticketStatus(ticket),
      signedInAt: iso(ticket.signedInAt),
      votedAt: iso(ticket.votedAt),
      presentAt: iso(ticket.presentAt),
    });
  }

  async sessionChanged(id: string): Promise<void> {
    const session = await this.repo.findSession(id);
    if (!session) return;
    const tickets = await this.repo.listTickets({ sessionId: id });
    this.publishSession(session, tickets, 'voting.session.updated');
  }

  /** Without names: the page asks again and gets what its reader may see. */
  listChanged({ eventId, sessionId }: { eventId: string | null; sessionId: string | null }): void {
    if (eventId) this.eventChanged(eventId);
    if (sessionId) {
      this.deps.realtime.publish(realtimeChannels.votingSession(sessionId), 'session.updated', {
        sessionId,
      });
    }
  }

  async opened(session: VotingSession, options: { sendEmail: boolean; locale: string }) {
    const tickets = await this.repo.listTickets({ sessionId: session.id });
    this.publishSession(session, tickets, 'voting.session.started');
    // Nobody can answer a roll call from their phone alone, or raise a hand there
    if (!isFormSession(session)) return;
    const voters = this.whoCanVote(session, tickets);
    await this.notifyVoters(session, voters);
    if (options.sendEmail) await this.sendOpenEmails(session, voters, options.locale);
  }

  deleted(sessionId: string): void {
    this.deps.realtime.publish(realtimeChannels.votingSession(sessionId), 'session.deleted', {
      sessionId,
    });
  }

  async seatReassigned(
    session: VotingSession,
    ticket: TicketRow,
    previousHolder: string | null,
  ): Promise<void> {
    this.ticketChanged(session.id, ticket);
    this.listChanged({ eventId: null, sessionId: session.id });
    for (const userId of new Set([ticket.holderUserId, previousHolder])) {
      if (userId) this.publishToUser(userId, session, 'voting.ticket.reassigned');
    }
    if (isFormSession(session)) {
      await this.notifyVoters(session, this.whoCanVote(session, [ticket]));
    }
  }

  /** Seats of an open vote were checked in late, or were not present after all. */
  async presenceChanged(session: VotingSession, tickets: readonly TicketRow[]): Promise<void> {
    if (tickets.length === 0) return;
    this.publishSession(session, tickets, 'voting.session.updated');
    // Once for somebody who also came in with proxies
    await this.notifyVoters(session, this.whoCanVote(session, tickets));
  }

  private whoCanVote(session: VotingSession, tickets: readonly TicketRow[]): TicketRow[] {
    return tickets.filter((ticket) => !blockIn(session, ticket));
  }

  private publishSession(
    session: VotingSession,
    tickets: readonly TicketRow[],
    event: 'voting.session.started' | 'voting.session.updated',
  ): void {
    this.deps.realtime.publish(
      realtimeChannels.votingSession(session.id),
      'session.updated',
      this.sessionPayload(session),
    );
    if (session.eventId) this.eventChanged(session.eventId);
    for (const userId of new Set(tickets.map((ticket) => ticket.holderUserId))) {
      if (userId) this.publishToUser(userId, session, event);
    }
  }

  /** Tells the whole plenary to look again, also people without a seat. It says nothing about the vote. */
  private eventChanged(eventId: string): void {
    this.deps.realtime.publish(realtimeChannels.agenda(eventId), 'voting.updated', { eventId });
  }

  /** Everybody who holds a seat, the person who opened the vote included. */
  private notifyVoters(session: VotingSession, tickets: readonly TicketRow[]): Promise<void> {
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

  private publishToUser(userId: string, session: VotingSession, event: string): void {
    // Somebody can have a seat in a draft already, and must not hear its name yet.
    if (!isVisibleToMembers(session, new Date())) return;
    this.deps.realtime.publish(realtimeChannels.user(userId), event, this.sessionPayload(session));
  }

  private sessionPayload(session: VotingSession) {
    return {
      sessionId: session.id,
      name: session.name,
      status: sessionStatus(session, new Date()),
      endsAt: iso(session.endsAt),
    };
  }

  private async sendOpenEmails(
    session: VotingSession,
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
        variables: { user, title: session.name, url: webUrl(this.deps, `/voting/${session.id}`) },
      })),
    );
  }
}
