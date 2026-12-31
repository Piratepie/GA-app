import {
  type AgendaItemDto,
  VotingSessionStatus,
  type VotingSessionSummaryDto,
} from '@ga-app/shared';

/**
 * The vote that the room deals with: the one of the item, or one that opened during the item. A vote
 * that was open before the item runs beside the assembly, sometimes for weeks. Before the vote of the
 * item opens, people discuss its topic, and after it they see the result until another one opens.
 */
export function nowVote<T extends Pick<VotingSessionSummaryDto, 'id' | 'status' | 'startsAt'>>(
  votes: readonly T[],
  item: Pick<AgendaItemDto, 'startedAt' | 'votingSession'> | undefined,
  hasTopic: boolean,
): T | undefined {
  if (!item) return undefined;
  const own = votes.find(({ id }) => id === item.votingSession?.id);
  if (own?.status === VotingSessionStatus.OPEN) return own;
  const opened = votes.find(
    ({ status, startsAt }) =>
      status === VotingSessionStatus.OPEN &&
      startsAt !== null &&
      item.startedAt !== null &&
      startsAt >= item.startedAt,
  );
  if (opened) return opened;
  return own?.status === VotingSessionStatus.READY && hasTopic ? undefined : own;
}
