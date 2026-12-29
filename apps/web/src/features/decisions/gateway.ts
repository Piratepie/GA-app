import type {
  DecisionDto,
  DecisionImportResult,
  DecisionListDto,
  RegisterVoteInput,
  SavePastDecisionPayload,
} from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut, apiUploadFile, withQuery } from '@/lib/api';

const DECISIONS = '/decisions';

export const decisionsGateway = {
  list: (filter: Record<string, string>) => apiGet<DecisionListDto>(withQuery(DECISIONS, filter)),
  get: (id: string) => apiGet<DecisionDto>(`${DECISIONS}/${id}`),
  save: (id: string | undefined, input: SavePastDecisionPayload) =>
    id ? apiPut<DecisionDto>(`${DECISIONS}/${id}`, input) : apiPost<DecisionDto>(DECISIONS, input),
  delete: (id: string) => apiDelete(`${DECISIONS}/${id}`),
  updateVote: (id: string, input: RegisterVoteInput) =>
    apiPut<DecisionDto>(`${DECISIONS}/${id}/register`, input),
  import: (file: File) => apiUploadFile<DecisionImportResult>(`${DECISIONS}/import`, file),
};
