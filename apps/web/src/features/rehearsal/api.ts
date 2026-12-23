import type { PracticeActionDto, PracticePersonDto, RehearsalStatusDto } from '@ga-app/shared';
import { REHEARSAL_PATH } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { BASE_PATH } from '@/lib/basePath';

export const REHEARSAL_HOME = `${REHEARSAL_PATH}/`;

const STATUS = ['rehearsal', 'status'];
const PEOPLE = ['rehearsal', 'people'];
const REFRESH_MS = 15_000;

// --- In the real app -----------------------------------------------------------------------------

export function useRehearsalStatus() {
  return useQuery({
    queryKey: STATUS,
    queryFn: () => apiGet<RehearsalStatusDto>('/rehearsal'),
    refetchInterval: REFRESH_MS,
  });
}

/** Starts a rehearsal. One that is running is thrown away and replaced. */
export function useStartRehearsal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<RehearsalStatusDto>('/rehearsal'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STATUS }),
  });
}

export function useEndRehearsal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete('/rehearsal'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STATUS }),
  });
}

// --- Inside the practice GA ----------------------------------------------------------------------

export function usePracticePeople() {
  return useQuery({
    queryKey: PEOPLE,
    queryFn: () => apiGet<{ people: PracticePersonDto[] }>('/practice/people'),
    refetchInterval: REFRESH_MS,
  });
}

/** Loads the page again afterwards, so that nothing of the previous person stays on the screen. */
export function useEnterRehearsal(returnTo: string) {
  return useMutation({
    mutationFn: (personId: string) => apiPost<void>('/practice/enter', { personId }),
    onSuccess: () => window.location.assign(`${BASE_PATH}${returnTo}`),
  });
}

/** Asks the practice people that nobody plays to do something. `path` says what, and where. */
export function usePracticeAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => apiPost<PracticeActionDto>(`/practice${path}`),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
