import type {
  ApplicationDto,
  CreateApplicationInput,
  CreateOpportunityPayload,
  OpportunitiesListDto,
  OpportunityDto,
  TopicDto,
  TopicFromApplicationInput,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, withQuery } from '@/lib/api';
import type { ApplicationReview, OpportunityAction, OpportunityFilter } from './domain/opportunity';

const OPPORTUNITIES = '/opportunities';
const one = (id: string) => `${OPPORTUNITIES}/${id}`;
const applications = (opportunityId: string) => `${one(opportunityId)}/applications`;

export const opportunitiesGateway = {
  list: (filter: OpportunityFilter) =>
    apiGet<OpportunitiesListDto>(withQuery(OPPORTUNITIES, { ...filter })),
  get: (id: string) => apiGet<OpportunityDto>(one(id)),
  save: (id: string | undefined, input: CreateOpportunityPayload) =>
    id ? apiPut<OpportunityDto>(one(id), input) : apiPost<OpportunityDto>(OPPORTUNITIES, input),
  run: (id: string, action: OpportunityAction) => apiPost<OpportunityDto>(`${one(id)}/${action}`),
  delete: (id: string) => apiDelete(one(id)),
};

export const applicationsGateway = {
  list: (opportunityId: string) =>
    apiGet<{ applications: ApplicationDto[] }>(applications(opportunityId)),
  save: (opportunityId: string, id: string | undefined, input: CreateApplicationInput) =>
    id
      ? apiPut<ApplicationDto>(`${applications(opportunityId)}/${id}`, input)
      : apiPost<ApplicationDto>(applications(opportunityId), input),
  withdraw: (opportunityId: string, id: string) =>
    apiDelete(`${applications(opportunityId)}/${id}`),
  review: (opportunityId: string, id: string, { decision, reviewMessage }: ApplicationReview) =>
    apiPost<ApplicationDto>(`${applications(opportunityId)}/${id}/${decision}`, { reviewMessage }),
  createTopic: (input: TopicFromApplicationInput) =>
    apiPost<TopicDto>('/topics/from-application', input),
};
