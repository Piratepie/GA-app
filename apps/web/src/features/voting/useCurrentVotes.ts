import { useVotingSessions } from './api';
import { selectCurrentVotes } from './currentVotes';

/** The votes that matter at this moment in the plenary, open ones first. */
export function useCurrentVotes(eventId: string, linkedSessionId: string | null, enabled: boolean) {
  const { data } = useVotingSessions({ archived: false, eventId: '' }, enabled);
  return selectCurrentVotes(data?.sessions ?? [], eventId, linkedSessionId);
}
