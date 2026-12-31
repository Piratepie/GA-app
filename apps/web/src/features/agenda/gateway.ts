import type {
  AddAgendaItemInput,
  AgendaAmendmentListDto,
  AgendaChangesDto,
  AgendaDto,
  AgendaImportPreviewDto,
  AgendaItemContextDto,
  AgendaItemDto,
  AnswerAgendaAmendmentInput,
  ProposalListDto,
  ProposeAgendaAmendmentInput,
  PublishAgendaInput,
  SaveAgendaItemContextInput,
  SaveAgendaItemInput,
  UpdateAgendaInput,
  UpdateAgendaItemInput,
  VotingSessionSummaryDto,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, apiUploadFile } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';

export type ItemPatch = Partial<Pick<AgendaItemDto, 'title' | 'startsAt' | 'minutes'>>;

/** Everything that is done with one tap. */
export type AgendaChange =
  | { action: 'settings'; input: UpdateAgendaInput }
  | { action: 'publish'; input: PublishAgendaInput }
  | { action: 'delete' }
  | { action: 'restore'; id: string }
  | { action: 'import'; file: File }
  | { action: 'tick'; id: string; isDone: boolean }
  | { action: 'current'; itemId: string | null }
  | { action: 'order'; itemIds: string[]; previous: string[] }
  | { action: 'deleteItem'; id: string }
  | { action: 'patchItem'; item: AgendaItemDto; patch: ItemPatch; previous: ItemPatch };

/** What somebody does with a procedural question on the agenda. */
export type AmendmentChange =
  | { action: 'propose'; input: ProposeAgendaAmendmentInput }
  | { action: 'answer'; id: string; input: AnswerAgendaAmendmentInput }
  | { action: 'withdraw'; id: string };

const itemPath = (id: string) => `/agenda/items/${id}`;
const ofEvent = (eventId: string) => new URLSearchParams({ eventId });

/** The address of the stream that tells what changes in an agenda. */
export const agendaEventsUrl = (eventId: string) => apiUrl(`/sse/agenda/${eventId}`);

/** The server only saves an item as a whole. */
const toInput = (item: AgendaItemDto): SaveAgendaItemInput => ({
  title: item.title,
  description: item.description,
  startsAt: item.startsAt,
  minutes: item.minutes,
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
    case 'delete':
      return apiDelete(base);
    case 'restore':
      return apiPost(`${base}/versions/${change.id}/restore`);
    case 'import':
      return apiUploadFile(`${base}/import`, change.file);
    case 'tick':
      return apiPut(`${itemPath(change.id)}/done`, { isDone: change.isDone });
    case 'current':
      return apiPut(`${base}/current`, { itemId: change.itemId });
    case 'order':
      return apiPut(`${base}/order`, { itemIds: change.itemIds, previous: change.previous });
    case 'deleteItem':
      return apiDelete(itemPath(change.id));
    case 'patchItem':
      return apiPut(itemPath(change.item.id), {
        ...toInput({ ...change.item, ...change.patch }),
        previous: toInput({ ...change.item, ...change.previous }),
      } satisfies UpdateAgendaItemInput);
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
  exportUrl: (eventId: string) => apiUrl(`/agenda/${eventId}/export`),
  previewImport: (eventId: string, file: File) =>
    apiUploadFile<AgendaImportPreviewDto>(`/agenda/${eventId}/import/preview`, file),
  amendments: (eventId: string) => apiGet<AgendaAmendmentListDto>(`/agenda/${eventId}/amendments`),
  changeAmendments,
  addItem: (eventId: string, input: AddAgendaItemInput) =>
    apiPost<AgendaDto>(`/agenda/${eventId}/items`, input),
  updateItem: (itemId: string, input: UpdateAgendaItemInput) =>
    apiPut<AgendaDto>(itemPath(itemId), input),
  context: (itemId: string) => apiGet<AgendaItemContextDto>(`${itemPath(itemId)}/context`),
  saveContext: (itemId: string, input: SaveAgendaItemContextInput) =>
    apiPut<AgendaItemContextDto>(`${itemPath(itemId)}/context`, input),
};

/** What an item can point to, and the topic that a question about it goes to. */
export const linkedGateway = {
  proposals: (eventId: string) => apiGet<ProposalListDto>(`/proposals?${ofEvent(eventId)}`),
  topics: (eventId: string) =>
    apiGet<{ topics: { id: string; name: string }[] }>(`/topics?${ofEvent(eventId)}&pageSize=100`),
  askInTopic: (topicId: string, input: { summary: string; text: string }) =>
    apiPost<unknown>(`/topics/${topicId}/posts`, {
      kind: 'QUESTION',
      isProcedural: true,
      ...input,
    }),
  votes: (eventId: string) =>
    apiGet<{ sessions: VotingSessionSummaryDto[] }>(`/voting-sessions?${ofEvent(eventId)}`),
};
