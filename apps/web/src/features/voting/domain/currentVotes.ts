import { VotingSessionStatus, type VotingSessionSummaryDto } from '@ga-app/shared';
import { isPublished } from './session';

/**
 * Every open vote of the event, and the vote of the current agenda item also before it opens and
 * after it ends, so that people see what is coming and then the result. A vote without an event
 * could belong to this plenary, so it counts too. Open votes come first.
 */
export function selectCurrentVotes<
  T extends Pick<VotingSessionSummaryDto, 'id' | 'eventId' | 'status'>,
>(sessions: readonly T[], eventId: string, linkedSessionId: string | null): T[] {
  const isOpen = (session: T) => session.status === VotingSessionStatus.OPEN;
  return sessions
    .filter((session) =>
      session.id === linkedSessionId
        ? isPublished(session)
        : isOpen(session) && (session.eventId === null || session.eventId === eventId),
    )
    .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)));
}
