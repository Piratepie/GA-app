import type {
  DecisionDto,
  DecisionImportResult,
  DecisionListDto,
  RegisterVoteInput,
  SavePastDecisionPayload,
} from '@ga-app/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiFetch, apiGet, apiPost, apiPut } from '@/lib/api';

const KEY = ['decisions'];

export function useDecisions(filter: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value !== ''));
  return useQuery({
    queryKey: [...KEY, 'list', query.toString()],
    queryFn: () => apiGet<DecisionListDto>(`/decisions?${query}`),
    // The filters stay in place while the next list is on its way.
    placeholderData: keepPreviousData,
  });
}

export function useDecision(id: string) {
  return useQuery({
    queryKey: [...KEY, 'one', id],
    queryFn: () => apiGet<DecisionDto>(`/decisions/${id}`),
  });
}

function useDecisionMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** Without an id it is a new one. */
export const useSaveDecision = (id?: string) =>
  useDecisionMutation((input: SavePastDecisionPayload) =>
    id ? apiPut<DecisionDto>(`/decisions/${id}`, input) : apiPost<DecisionDto>('/decisions', input),
  );

export function useDeleteDecision(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete(`/decisions/${id}`),
    // Not the decision itself: its page is still open and would ask for it again.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'list'] }),
  });
}

export const useUpdateRegisterVote = (id: string) =>
  useDecisionMutation((input: RegisterVoteInput) =>
    apiPut<DecisionDto>(`/decisions/${id}/register`, input),
  );

export const useImportDecisions = () =>
  useDecisionMutation((file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<DecisionImportResult>('/decisions/import', { method: 'POST', body: form });
  });
