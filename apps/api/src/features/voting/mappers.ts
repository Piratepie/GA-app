import {
  DEFAULT_VOTING_RULES,
  MajorityRulesSchema,
  type SessionPermission,
  type VotingBallotDto,
  type VotingRules,
  type VotingSessionStatus,
  type VotingSessionSummaryDto,
  type VotingTicketDto,
  type VotingTicketStatus,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { fullName } from '../../core/db/users.js';
import type { VotingSession } from '../../generated/prisma/client.js';
import type { BallotRow, SessionRow, TicketRow } from './repository.js';

export function parseRules(raw: unknown): VotingRules | null {
  const parsed = MajorityRulesSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Once voting has started the rules are fixed, whatever happens to the defaults later. */
export function resolveRules(session: VotingSession, instanceDefault: unknown): VotingRules {
  return (
    parseRules(session.appliedMajorityRules) ??
    parseRules(session.majorityRulesOverride) ??
    parseRules(instanceDefault) ??
    DEFAULT_VOTING_RULES
  );
}

export function isVisibleToMembers(session: VotingSession, now: Date): boolean {
  return session.publishedSince !== null && session.publishedSince <= now;
}

export function sessionStatus(session: VotingSession, now: Date): VotingSessionStatus {
  if (session.resultsPublished) return 'PUBLISHED';
  if (session.startsAt && session.endsAt) return session.endsAt > now ? 'OPEN' : 'ENDED';
  if (session.publishedSince === null) return 'DRAFT';
  return session.publishedSince > now ? 'SCHEDULED' : 'READY';
}

export function toSummaryDto(
  session: SessionRow,
  permissions: ReadonlySet<SessionPermission>,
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
    canManage: permissions.size > 0,
    myPermissions: [...permissions],
    scrutineers: session.scrutineers.map((entry) => entry.userId),
    helpers:
      permissions.size > 0
        ? session.helpers.map(({ userId, roleId, role }) => ({
            userId,
            roleId,
            roleName: role.name,
          }))
        : [],
    majorityRulesOverride: parseRules(session.majorityRulesOverride),
    quorumRule: session.quorumRule,
  };
}

/** The abstain option stays internal: clients express an abstention as `optionId: null`. */
export function toBallotDto(ballot: BallotRow): VotingBallotDto {
  return {
    id: ballot.id,
    text: ballot.text,
    majorityType: ballot.majorityType,
    isApproval: ballot.isApproval,
    sortOrder: ballot.sortOrder,
    options: ballot.options
      .filter((option) => !option.isAbstain)
      .map(({ id, label, sortOrder }) => ({ id, label, sortOrder })),
  };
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

export function toTicketDto(ticket: TicketRow, viewerId: string): VotingTicketDto {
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
  };
}
