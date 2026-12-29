import { VotingSessionStatus, type VotingSessionSummaryDto } from '@ga-app/shared';

/**
 * Whether a vote belongs on the voting screen. An open vote always does, whatever event it is
 * linked to, because nobody may miss it. So does a vote without an event: nothing tells us that
 * it belongs to an earlier assembly.
 */
export function mattersNow(
  { status, eventId }: Pick<VotingSessionSummaryDto, 'status' | 'eventId'>,
  currentEventId: string | undefined,
): boolean {
  return (
    status === VotingSessionStatus.OPEN || !eventId || !currentEventId || eventId === currentEventId
  );
}
