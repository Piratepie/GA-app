import type {
  CreateApplicationInput,
  CreateOpportunityPayload,
  TopicFromApplicationInput,
} from '@ga-app/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useChange } from '@/lib/useChange';
import {
  type ApplicationReview,
  type OpportunityAction,
  type OpportunityFilter,
  untilOpening,
} from './domain/opportunity';
import { applicationsGateway, opportunitiesGateway } from './gateway';

const ALL = ['opportunities'];
const detailKey = (id: string) => [...ALL, 'detail', id];

export function useOpportunities(filter: OpportunityFilter) {
  return useQuery({
    queryKey: [...ALL, 'list', filter],
    queryFn: () => opportunitiesGateway.list(filter),
    placeholderData: keepPreviousData,
  });
}

export function useOpportunity(id: string) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => opportunitiesGateway.get(id),
    // Shows the Apply button when the planned moment comes; the server says whether it is open
    refetchInterval: ({ state }) => untilOpening(state.data),
  });
}

/** Creates an opportunity, or updates the one with the given id. */
export const useSaveOpportunity = (id: string | undefined) =>
  useChange([ALL], (input: CreateOpportunityPayload) => opportunitiesGateway.save(id, input));

export const useOpportunityAction = (id: string) =>
  useChange([ALL], (action: OpportunityAction) => opportunitiesGateway.run(id, action));

export const useDeleteOpportunity = (id: string) =>
  useChange([[...ALL, 'list']], () => opportunitiesGateway.delete(id));

export function useApplications(id: string) {
  return useQuery({
    queryKey: [...detailKey(id), 'applications'],
    queryFn: () => applicationsGateway.list(id),
  });
}

/** Hands in an application, or a rejected one again. */
export const useSaveApplication = (opportunityId: string, id: string | undefined) =>
  useChange([ALL], (input: CreateApplicationInput) =>
    applicationsGateway.save(opportunityId, id, input),
  );

export const useWithdrawApplication = (opportunityId: string, id: string) =>
  useChange([ALL], () => applicationsGateway.withdraw(opportunityId, id));

export const useReviewApplication = (opportunityId: string, id: string) =>
  useChange([ALL], (review: ApplicationReview) =>
    applicationsGateway.review(opportunityId, id, review),
  );

export const useCreateTopicFromApplication = () =>
  useChange([ALL], (input: TopicFromApplicationInput) => applicationsGateway.createTopic(input));
