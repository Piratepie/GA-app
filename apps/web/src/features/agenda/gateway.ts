import type {
  AddAgendaItemInput,
  AgendaAmendmentListDto,
  AgendaChangesDto,
  AgendaDto,
  AgendaItemContextDto,
  AgendaItemDto,
  AnswerAgendaAmendmentInput,
  CoverQuestionInput,
  CreateVotingSessionPayload,
  ProposalListDto,
  ProposeAgendaAmendmentInput,
  ProposeMotionPayload,
  PublishAgendaInput,
  RejectQuestionInput,
  ReplaceBallotsInput,
  RequestFloorPayload,
  SaveAgendaItemContextInput,
  SaveAgendaItemInput,
  UpdateAgendaInput,
  UpdateMotionInput,
  VotingSessionDto,
  VotingSessionSummaryDto,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';

/** Everything that is done with one tap. */
export type AgendaChange =
  | { action: 'settings'; input: UpdateAgendaInput }
  | { action: 'publish'; input: PublishAgendaInput }
  | { action: 'current'; itemId: string | null }
  | { action: 'order'; itemIds: string[] }
  | { action: 'deleteItem'; id: string }
  | { action: 'setMinutes'; item: AgendaItemDto; minutes: number }
  | { action: 'requestFloor'; input: RequestFloorPayload }
  | { action: 'removeSpeaker'; id: string }
  | { action: 'coverQuestion'; id: string; input: CoverQuestionInput }
  | { action: 'rejectQuestion'; id: string; input: RejectQuestionInput }
  | { action: 'giveFloor'; id: string }
  | { action: 'endSpeech' }
  | { action: 'propose'; input: ProposeMotionPayload }
  | { action: 'withdrawMotion'; id: string }
  | { action: 'object'; id: string; isObjecting: boolean }
  | { action: 'updateMotion'; id: string; input: UpdateMotionInput };

/** What somebody does with an amendment to the provisional agenda. */
export type AmendmentChange =
  | { action: 'propose'; input: ProposeAgendaAmendmentInput }
  | { action: 'answer'; id: string; input: AnswerAgendaAmendmentInput }
  | { action: 'withdraw'; id: string };

const itemPath = (id: string) => `/agenda/items/${id}`;
const ofEvent = (eventId: string) => new URLSearchParams({ eventId });

/** The address of the stream that tells what changes in an agenda. */
export const agendaEventsUrl = (eventId: string) => apiUrl(`/sse/agenda/${eventId}`);

/** The server only saves an item as a whole. */
const withMinutes = (item: AgendaItemDto, minutes: number): SaveAgendaItemInput => ({
  title: item.title,
  description: item.description,
  startsAt: item.startsAt,
  minutes,
  proposalId: item.proposal?.id ?? null,
  topicId: item.topic?.id ?? null,
  votingSessionId: item.votingSession?.id ?? null,
});

function change(eventId: string, change: AgendaChange): Promise<AgendaDto> {
  const base = `/agenda/${eventId}`;
  switch (change.action) {
    case 'settings':
      return apiPut(base, change.input);
    case 'publish':
      return apiPost(`${base}/publications`, change.input);
    case 'current':
      return apiPut(`${base}/current`, { itemId: change.itemId });
    case 'order':
      return apiPut(`${base}/order`, { itemIds: change.itemIds });
    case 'deleteItem':
      return apiDelete(itemPath(change.id));
    case 'setMinutes':
      return apiPut(itemPath(change.item.id), withMinutes(change.item, change.minutes));
    case 'requestFloor':
      return apiPost(`${base}/speakers`, change.input);
    case 'removeSpeaker':
      return apiDelete(`${base}/speakers/${change.id}`);
    case 'coverQuestion':
      return apiPost(`${base}/speakers/${change.id}/covered`, change.input);
    case 'rejectQuestion':
      return apiPost(`${base}/speakers/${change.id}/reject`, change.input);
    case 'giveFloor':
      return apiPost(`${base}/speakers/${change.id}/call`);
    case 'endSpeech':
      return apiPost(`${base}/speakers/finish`);
    case 'propose':
      return apiPost(`${base}/motions`, change.input);
    case 'withdrawMotion':
      return apiDelete(`${base}/motions/${change.id}`);
    case 'object': {
      const path = `${base}/motions/${change.id}/objection`;
      return change.isObjecting ? apiPut(path, {}) : apiDelete(path);
    }
    case 'updateMotion':
      return apiPut(`${base}/motions/${change.id}`, change.input);
  }
}

function changeAmendments(
  eventId: string,
  change: AmendmentChange,
): Promise<AgendaAmendmentListDto> {
  const base = `/agenda/${eventId}/amendments`;
  switch (change.action) {
    case 'propose':
      return apiPost(base, change.input);
    case 'answer':
      return apiPut(`${base}/${change.id}`, change.input);
    case 'withdraw':
      return apiDelete(`${base}/${change.id}`);
  }
}

export const agendaGateway = {
  /** Without an event the agenda of the current assembly. */
  get: (eventId: string) => apiGet<AgendaDto>(`/agenda${eventId ? `?${ofEvent(eventId)}` : ''}`),
  change,
  changes: (eventId: string) => apiGet<AgendaChangesDto>(`/agenda/${eventId}/changes`),
  amendments: (eventId: string) => apiGet<AgendaAmendmentListDto>(`/agenda/${eventId}/amendments`),
  changeAmendments,
  saveItem: (eventId: string, itemId: string | null, input: AddAgendaItemInput) =>
    itemId
      ? apiPut<AgendaDto>(itemPath(itemId), input)
      : apiPost<AgendaDto>(`/agenda/${eventId}/items`, input),
  context: (itemId: string) => apiGet<AgendaItemContextDto>(`${itemPath(itemId)}/context`),
  saveContext: (itemId: string, input: SaveAgendaItemContextInput) =>
    apiPut<AgendaItemContextDto>(`${itemPath(itemId)}/context`, input),
};

/** What an item can point to, and what a procedural proposal needs from the votes. */
export const linkedGateway = {
  proposals: (eventId: string) => apiGet<ProposalListDto>(`/proposals?${ofEvent(eventId)}`),
  topics: (eventId: string) =>
    apiGet<{ topics: { id: string; name: string }[] }>(`/topics?${ofEvent(eventId)}&pageSize=100`),
  votes: (eventId: string) =>
    apiGet<{ sessions: VotingSessionSummaryDto[] }>(`/voting-sessions?${ofEvent(eventId)}`),
  createVote: (input: CreateVotingSessionPayload) =>
    apiPost<VotingSessionDto>('/voting-sessions', input),
  setBallots: (voteId: string, input: ReplaceBallotsInput) =>
    apiPut<unknown>(`/voting-sessions/${voteId}/ballots`, input),
  copyVoters: (voteId: string, sourceSessionId: string) =>
    apiPost<unknown>(`/voting-sessions/${voteId}/voters/import-from-session`, { sourceSessionId }),
};
