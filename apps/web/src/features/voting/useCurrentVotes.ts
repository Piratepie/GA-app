import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { useVotingSessions } from './api';
import { selectCurrentVotes } from './currentVotes';

/** The votes that matter at this moment in the plenary, open ones first. */
export function useCurrentVotes(eventId: string, linkedSessionId: string | null, enabled: boolean) {
  const select = (sessions: VotingSessionSummaryDto[]) =>
    selectCurrentVotes(sessions, eventId, linkedSessionId);
  const { data } = useVotingSessions(
    { archived: false, eventId: '' },
    {
      enabled,
      // The status decides whether a vote gets the frame or a closed row, so it has to be right.
      pollWhile: (sessions) =>
        select(sessions).some(({ status }) => status === 'READY' || status === 'OPEN'),
    },
  );
  return select(data?.sessions ?? []);
}
