import { callingOrder, type VotingSessionDto, type VotingTicketDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useStartingOrganisation } from './queries';
import { StartingOrganisationNotice } from './StartingOrganisationNotice';

/**
 * The seats of a session in the order in which the chair calls them out: by name, from the
 * starting country of the event. `notice` tells the chair where the list starts and why.
 */
export function useCallingOrder(session: Pick<VotingSessionDto, 'eventId' | 'tickets'>): {
  seats: VotingTicketDto[];
  notice: ReactNode;
} {
  const { data } = useStartingOrganisation(session.eventId);
  const newest = data?.picks[0];
  const fromStart = newest ? callingOrder(session.tickets, newest) : null;
  return {
    seats: fromStart ?? [...session.tickets].sort((a, b) => a.label.localeCompare(b.label)),
    notice: data ? <StartingOrganisationNotice data={data} isInList={fromStart !== null} /> : null,
  };
}
