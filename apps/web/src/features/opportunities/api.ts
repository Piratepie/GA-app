import type {
  ApplicationDto,
  CreateApplicationInput,
  CreateOpportunityPayload,
  OpportunitiesListDto,
  OpportunityDto,
  TopicDto,
  TopicFromApplicationInput,
} from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const ALL = ['opportunities'] as const;
const detailKey = (id: string) => ['opportunities', 'detail', id] as const;
const base = (id: string) => `/opportunities/${id}`;

export interface OpportunityFilter {
  search: string;
  archivedFromYear: string;
  page: string;
}

export function useOpportunities(filter: OpportunityFilter) {
  const params = new URLSearchParams({ page: filter.page });
  if (filter.search) params.set('search', filter.search);
  if (filter.archivedFromYear) params.set('archivedFromYear', filter.archivedFromYear);
  return useQuery({
    queryKey: [...ALL, 'list', filter],
    queryFn: () => apiGet<OpportunitiesListDto>(`/opportunities?${params}`),
    placeholderData: (previous) => previous,
  });
}

const MINUTE_MS = 60_000;

/** A check now and then: often enough around the opening, and never for something that is open. */
function untilOpening(opportunity: OpportunityDto | undefined): number | false {
  if (!opportunity?.willOpenAt) return false;
  const remaining = Date.parse(opportunity.willOpenAt) - Date.now();
  return Math.min(Math.max(remaining, 5_000), 10 * MINUTE_MS);
}

export function useOpportunity(id: string) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => apiGet<OpportunityDto>(base(id)),
    // Shows the Apply button when the planned moment comes; the server says whether it is open
    refetchInterval: ({ state }) => untilOpening(state.data),
  });
}

export function useApplications(id: string) {
  return useQuery({
    queryKey: [...detailKey(id), 'applications'],
    queryFn: () => apiGet<{ applications: ApplicationDto[] }>(`${base(id)}/applications`),
  });
}

function useOpportunityMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL }),
  });
}

/** Creates an opportunity, or updates the one with the given id. */
export function useSaveOpportunity(id: string | undefined) {
  return useOpportunityMutation((input: CreateOpportunityPayload) =>
    id ? apiPut<OpportunityDto>(base(id), input) : apiPost<OpportunityDto>('/opportunities', input),
  );
}

export type OpportunityAction = 'open' | 'close' | 'archive' | 'unarchive' | 'duplicate';

export function useOpportunityAction(id: string) {
  return useOpportunityMutation((action: OpportunityAction) =>
    apiPost<OpportunityDto>(`${base(id)}/${action}`),
  );
}

export function useDeleteOpportunity(id: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, void>({
    mutationFn: () => apiDelete(base(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...ALL, 'list'] }),
  });
}

/** Hands in an application, or a rejected one again. */
export function useSaveApplication(opportunityId: string, id: string | undefined) {
  const path = `${base(opportunityId)}/applications`;
  return useOpportunityMutation((input: CreateApplicationInput) =>
    id ? apiPut<ApplicationDto>(`${path}/${id}`, input) : apiPost<ApplicationDto>(path, input),
  );
}

export function useWithdrawApplication(opportunityId: string, id: string) {
  return useOpportunityMutation(() => apiDelete(`${base(opportunityId)}/applications/${id}`));
}

export function useReviewApplication(opportunityId: string, id: string) {
  return useOpportunityMutation(
    ({ decision, reviewMessage }: { decision: 'approve' | 'reject'; reviewMessage: string }) =>
      apiPost<ApplicationDto>(`${base(opportunityId)}/applications/${id}/${decision}`, {
        reviewMessage,
      }),
  );
}

export function useCreateTopicFromApplication() {
  return useOpportunityMutation((input: TopicFromApplicationInput) =>
    apiPost<TopicDto>('/topics/from-application', input),
  );
}
