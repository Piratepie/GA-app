import { REHEARSAL_PATH } from '@ga-app/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BASE_PATH } from '@/lib/basePath';
import { AFTER_REFUSAL_TOO, useChange } from '@/lib/useChange';
import { practiceGateway, rehearsalGateway } from './gateway';

export const REHEARSAL_HOME = `${REHEARSAL_PATH}/`;

const STATUS = ['rehearsal', 'status'];
const PEOPLE = ['rehearsal', 'people'];
const REFRESH_MS = 15_000;

// --- In the real app -----------------------------------------------------------------------------

export const useRehearsalStatus = () =>
  useQuery({ queryKey: STATUS, queryFn: rehearsalGateway.status, refetchInterval: REFRESH_MS });

export const useStartRehearsal = () =>
  useChange([STATUS], () => rehearsalGateway.start(), AFTER_REFUSAL_TOO);

export const useEndRehearsal = () =>
  useChange([STATUS], () => rehearsalGateway.end(), AFTER_REFUSAL_TOO);

// --- Inside the practice GA ----------------------------------------------------------------------

export const usePracticePeople = () =>
  useQuery({ queryKey: PEOPLE, queryFn: practiceGateway.people, refetchInterval: REFRESH_MS });

/** Loads the page again afterwards, so that nothing of the previous person stays on the screen. */
export function useEnterRehearsal(returnTo: string) {
  return useMutation({
    mutationFn: practiceGateway.enter,
    onSuccess: () => window.location.assign(`${BASE_PATH}${returnTo}`),
  });
}

/** Asks the practice people that nobody plays to do something. It can change every screen. */
export const usePracticeAction = () => useChange([[]], (path: string) => practiceGateway.act(path));

/** The address of the agenda page does not always say which event it shows. */
export async function speakersPath(eventId: string | null): Promise<string> {
  return `/agenda/${eventId || (await practiceGateway.currentEventId()) || 'none'}/speakers`;
}
