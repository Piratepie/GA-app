import {
  MajoritySchema,
  type SeatBlock,
  type VotingBallotDto,
  type VotingSessionStatus,
  type VotingSessionSummaryDto,
  type VotingTicketDto,
  type VotingTicketStatus,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { fullName } from '../../core/db/users.js';
import type { VotingBallot, VotingSession } from '../../generated/prisma/client.js';
import type { TicketRow } from './repository.js';

export function isVisibleToMembers(session: VotingSession, now: Date): boolean {
  return session.publishedSince !== null && session.publishedSince <= now;
}

/** People vote in it by themselves, until a moment that was set. */
export const isFormSession = ({ type }: Pick<VotingSession, 'type'>): boolean =>
  type === 'FORM_PUBLIC' || type === 'FORM_SECRET';

export function sessionStatus(session: VotingSession, now: Date): VotingSessionStatus {
  if (session.resultsPublished) return 'PUBLISHED';
  // A roll call and a show of hands have no end until their result is published
  if (session.startsAt) return !session.endsAt || session.endsAt > now ? 'OPEN' : 'ENDED';
  if (session.publishedSince === null) return 'DRAFT';
  return session.publishedSince > now ? 'SCHEDULED' : 'READY';
}

export function toSummaryDto(
  session: VotingSession,
  numOfBallots: number,
  now: Date,
): VotingSessionSummaryDto {
  return {
    id: session.id,
    name: session.name,
    description: session.description,
    type: session.type,
    isWeighted: session.isWeighted,
    eventId: session.eventId,
    publishedSince: iso(session.publishedSince),
    startsAt: iso(session.startsAt),
    endsAt: iso(session.endsAt),
    plannedOpening:
      session.willStartAt && session.willEndAt
        ? {
            startsAt: iso(session.willStartAt),
            endsAt: iso(session.willEndAt),
            sendOpenEmail: session.willSendEmail,
          }
        : null,
    timezone: session.timezone,
    resultsPublished: session.resultsPublished,
    publishedAt: iso(session.publishedAt),
    archivedAt: iso(session.archivedAt),
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    status: sessionStatus(session, now),
    quorumRule: session.quorumRule,
    numOfBallots,
  };
}

/** An abstention has no option: everybody sends and gets it as null. */
export const optionIdOf = (ballotId: string, choice: number): string => `${ballotId}-${choice}`;

export function toBallotDto(ballot: VotingBallot): VotingBallotDto {
  return {
    id: ballot.id,
    text: ballot.text,
    majority: MajoritySchema.parse(ballot.majority),
    isApproval: ballot.isApproval,
    options: ballot.options.map((label, choice) => ({ id: optionIdOf(ballot.id, choice), label })),
  };
}

/** The place of an option in its ballot, null for an abstention, undefined when it is not there. */
export function choiceOf(ballot: VotingBallot, optionId: string | null): number | null | undefined {
  if (optionId === null) return null;
  const choice = ballot.options.findIndex((_, index) => optionIdOf(ballot.id, index) === optionId);
  return choice < 0 ? undefined : choice;
}

export function ticketStatus(ticket: {
  votedAt: Date | null;
  signedInAt: Date | null;
}): VotingTicketStatus {
  if (ticket.votedAt) return 'VOTED';
  return ticket.signedInAt ? 'SIGNED_IN' : 'NOT_SIGNED_IN';
}

export function holderName(ticket: TicketRow): string | null {
  if (!ticket.holder) return null;
  return fullName(ticket.holder) || null;
}

/** `isByRollCall`: only seats that are present can vote. */
export function blockOf(
  ticket: Pick<TicketRow, 'votedAt' | 'isGuest' | 'holderUserId' | 'holderEmail' | 'presentAt'>,
  isByRollCall: boolean,
): SeatBlock | null {
  if (ticket.votedAt) return null;
  if (!ticket.isGuest && !ticket.holderUserId && !ticket.holderEmail) return 'NO_VOTER';
  return isByRollCall && !ticket.presentAt ? 'NOT_PRESENT' : null;
}

export function toTicketDto(
  ticket: TicketRow,
  viewerId: string,
  isByRollCall = false,
): VotingTicketDto {
  return {
    id: ticket.id,
    voterIdentifier: ticket.voterIdentifier,
    label: ticket.label,
    weight: ticket.weight,
    isOwn: ticket.holderUserId === viewerId,
    holderUserId: ticket.holderUserId,
    holderName: holderName(ticket),
    holderEmail: ticket.holderEmail,
    isGuest: ticket.isGuest,
    hasGuestCode: ticket.guestCodeHash !== null,
    status: ticketStatus(ticket),
    signedInAt: iso(ticket.signedInAt),
    votedAt: iso(ticket.votedAt),
    presentAt: iso(ticket.presentAt),
    blockedBy: blockOf(ticket, isByRollCall),
  };
}
