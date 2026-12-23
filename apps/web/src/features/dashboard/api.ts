import type { SaveUsefulLinkInput, UsefulLinkDto } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const LINKS = ['useful-links'] as const;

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
