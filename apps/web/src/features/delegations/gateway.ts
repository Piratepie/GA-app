import type {
  AnswerProxyInput,
  DelegationDto,
  DelegationListDto,
  ReviewDelegationInput,
  SaveDelegationPayload,
  SignDelegationInput,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, withQuery } from '@/lib/api';

const one = (id: string) => `/delegations/${id}`;

export const delegationsGateway = {
  /** Without an event those for the current assembly. */
  list: (eventId: string) => apiGet<DelegationListDto>(withQuery('/delegations', { eventId })),
  save: (eventId: string, organisationId: string, input: SaveDelegationPayload) =>
    apiPut<DelegationDto>(`${one(eventId)}/${organisationId}`, input),
  sign: (id: string, input: SignDelegationInput) =>
    apiPost<DelegationDto>(`${one(id)}/signature`, input),
  answerProxy: (id: string, input: AnswerProxyInput) =>
    apiPost<DelegationDto>(`${one(id)}/proxy-answer`, input),
  review: (id: string, input: ReviewDelegationInput) =>
    apiPost<DelegationDto>(`${one(id)}/review`, input),
  delete: (id: string) => apiDelete(one(id)),
};
