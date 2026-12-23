import type {
  CommunicationDto,
  CommunicationsListDto,
  SaveCommunicationPayload,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

/** In the API and the database, an article is still called a communication. */
const NEWS = ['communications'] as const;

/** Leaves out what is empty. */
export function useArticles(filter: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value !== ''));
  return useQuery({
    queryKey: [...NEWS, 'list', query.toString()],
    queryFn: () => apiGet<CommunicationsListDto>(`/communications?${query}`),
    placeholderData: (previous) => previous,
  });
}

export function useArticle(id: string) {
  return useQuery({
    queryKey: [...NEWS, 'detail', id],
    queryFn: () => apiGet<CommunicationDto>(`/communications/${id}`),
  });
}

function useNewsMutation<TInput, TOutput>(
  mutationFn: (input: TInput) => Promise<TOutput>,
  queryKey: readonly string[] = NEWS,
) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
}

export function useSaveArticle(id: string | undefined) {
  return useNewsMutation((input: SaveCommunicationPayload) =>
    id
      ? apiPut<CommunicationDto>(`/communications/${id}`, input)
      : apiPost<CommunicationDto>('/communications', input),
  );
}

export function useArchiveArticle(id: string) {
  return useNewsMutation((archive: boolean) =>
    apiPost<CommunicationDto>(`/communications/${id}/${archive ? 'archive' : 'unarchive'}`),
  );
}

export function useDeleteArticle(id: string) {
  // Only the list: the article itself is gone, and the page that shows it is still open
  return useNewsMutation(() => apiDelete(`/communications/${id}`), [...NEWS, 'list']);
}
