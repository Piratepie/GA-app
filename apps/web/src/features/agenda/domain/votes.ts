import {
  type CreateVotingSessionPayload,
  type MotionDto,
  MotionKind,
  type VotingSessionSummaryDto,
} from '@ga-app/shared';

/** Votes and roll calls whose voters can be used again, the newest first. */
export function reusableVotes(
  sessions: readonly VotingSessionSummaryDto[],
): VotingSessionSummaryDto[] {
  return sessions
    .filter((session) => session.canManage)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Statutes 38.6: a vote on a person is secret, a procedural vote is public. */
export function motionVote(
  { kind }: Pick<MotionDto, 'kind'>,
  eventId: string,
  name: string,
): CreateVotingSessionPayload {
  return {
    name,
    type: kind === MotionKind.EXCLUDE ? 'FORM_SECRET' : 'FORM_PUBLIC',
    isWeighted: true,
    eventId,
    publishedSince: 'now',
  };
}
