import type {
  AgendaDto,
  CreateVotingSessionPayload,
  DecideProposalInput,
  ProposalDto,
  ProposalListDto,
  ReplaceBallotsInput,
  ReviewProposalInput,
  SaveAgendaItemInput,
  SubmitProposalPayload,
  UpdateProposalPayload,
  VotingSessionDto,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, withQuery } from '@/lib/api';

const PROPOSALS = '/proposals';
const one = (id: string) => `${PROPOSALS}/${id}`;

export const proposalsGateway = {
  /** Without an event those of the current assembly. */
  list: (eventId: string) => apiGet<ProposalListDto>(withQuery(PROPOSALS, { eventId })),
  get: (id: string) => apiGet<ProposalDto>(one(id)),
  submit: (input: SubmitProposalPayload) => apiPost<ProposalDto>(PROPOSALS, input),
  update: (id: string, input: UpdateProposalPayload) => apiPut<ProposalDto>(one(id), input),
  withdraw: (id: string) => apiPost<ProposalDto>(`${one(id)}/withdraw`),
  delete: (id: string) => apiDelete(one(id)),
  review: (id: string, input: ReviewProposalInput) =>
    apiPost<ProposalDto>(`${one(id)}/review`, input),
  decide: (id: string, input: DecideProposalInput) =>
    apiPut<ProposalDto>(`${one(id)}/decision`, input),
};

/** What a proposal starts in other parts of the app. */
export const linkedGateway = {
  addToAgenda: (eventId: string, item: Partial<SaveAgendaItemInput>) =>
    apiPost<AgendaDto>(`/agenda/${eventId}/items`, item),
  createVote: (input: CreateVotingSessionPayload) =>
    apiPost<VotingSessionDto>('/voting-sessions', input),
  setBallots: (voteId: string, input: ReplaceBallotsInput) =>
    apiPut<unknown>(`/voting-sessions/${voteId}/ballots`, input),
};
