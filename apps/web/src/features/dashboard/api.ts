import type {
  CommunicationDto,
  CommunicationsListDto,
  DeadlineDto,
  DeadlinesListDto,
  SaveCommunicationPayload,
  SaveDeadlinePayload,
  SaveUsefulLinkInput,
  UsefulLinkDto,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const COMMUNICATIONS = ['communications'] as const;
const DEADLINES = ['deadlines'] as const;
const LINKS = ['useful-links'] as const;

const yearQuery = (year: string) => (year ? `?year=${year}` : '');

/** With an empty year: what is current. Otherwise everything of that year. */
export function useCommunications(year: string) {
  return useQuery({
    queryKey: [...COMMUNICATIONS, 'list', year],
    queryFn: () => apiGet<CommunicationsListDto>(`/communications${yearQuery(year)}`),
    placeholderData: (previous) => previous,
  });
}

export function useCommunication(id: string) {
  return useQuery({
    queryKey: [...COMMUNICATIONS, 'detail', id],
    queryFn: () => apiGet<CommunicationDto>(`/communications/${id}`),
  });
}

export function useDeadlines(year: string) {
  return useQuery({
    queryKey: [...DEADLINES, year],
    queryFn: () => apiGet<DeadlinesListDto>(`/deadlines${yearQuery(year)}`),
    placeholderData: (previous) => previous,
  });
}

export function useUsefulLinks() {
  return useQuery({
    queryKey: LINKS,
    queryFn: () => apiGet<{ links: UsefulLinkDto[] }>('/useful-links'),
  });
}

function useDashboardMutation<TInput, TOutput>(
  queryKey: readonly string[],
  mutationFn: (input: TInput) => Promise<TOutput>,
) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
}

export function useSaveCommunication(id: string | undefined) {
  return useDashboardMutation(COMMUNICATIONS, (input: SaveCommunicationPayload) =>
    id
      ? apiPut<CommunicationDto>(`/communications/${id}`, input)
      : apiPost<CommunicationDto>('/communications', input),
  );
}

export function useArchiveCommunication(id: string) {
  return useDashboardMutation(COMMUNICATIONS, (archive: boolean) =>
    apiPost<CommunicationDto>(`/communications/${id}/${archive ? 'archive' : 'unarchive'}`),
  );
}

export function useDeleteCommunication(id: string) {
  return useDashboardMutation([...COMMUNICATIONS, 'list'], () =>
    apiDelete(`/communications/${id}`),
  );
}

export function useSaveDeadline(id: string | undefined) {
  return useDashboardMutation(DEADLINES, (input: SaveDeadlinePayload) =>
    id ? apiPut<DeadlineDto>(`/deadlines/${id}`, input) : apiPost<DeadlineDto>('/deadlines', input),
  );
}

export function useDeleteDeadline() {
  return useDashboardMutation(DEADLINES, (id: string) => apiDelete(`/deadlines/${id}`));
}

export function useSaveLink(id: string | undefined) {
  return useDashboardMutation(LINKS, (input: SaveUsefulLinkInput) =>
    id
      ? apiPut<UsefulLinkDto>(`/useful-links/${id}`, input)
      : apiPost<UsefulLinkDto>('/useful-links', input),
  );
}

export function useDeleteLink() {
  return useDashboardMutation(LINKS, (id: string) => apiDelete(`/useful-links/${id}`));
}

export function useSwapLinks() {
  return useDashboardMutation(LINKS, ({ id, otherLinkId }: { id: string; otherLinkId: string }) =>
    apiPost<{ links: UsefulLinkDto[] }>(`/useful-links/${id}/swap-sort`, { otherLinkId }),
  );
}
