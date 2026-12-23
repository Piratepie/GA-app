import type {
  DeadlineDto,
  DeadlinesListDto,
  SaveDeadlinePayload,
  SaveUsefulLinkInput,
  UsefulLinkDto,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const DEADLINES = ['deadlines'] as const;
const LINKS = ['useful-links'] as const;

const yearQuery = (year: string) => (year ? `?year=${year}` : '');

/** With an empty year: what is coming. Otherwise everything of that year. */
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
