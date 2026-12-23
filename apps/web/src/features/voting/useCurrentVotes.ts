import { useVotingSessions } from './api';
import { selectCurrentVotes } from './currentVotes';

/** The votes that matter at this moment in the plenary, open ones first. */
export function useCurrentVotes(eventId: string, linkedSessionId: string | null) {
  const { data } = useVotingSessions({ archived: false, eventId: '' });
  return selectCurrentVotes(data?.sessions ?? [], eventId, linkedSessionId);
}
