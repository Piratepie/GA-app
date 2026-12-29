import type { LegalDocumentDto, LegalDocumentsDto, SaveLegalDocumentInput } from '@ga-app/shared';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const DOCUMENTS = '/legal-documents';

export const legalGateway = {
  list: () => apiGet<LegalDocumentsDto>(DOCUMENTS),
  get: (id: string) => apiGet<LegalDocumentDto>(`${DOCUMENTS}/${id}`),
  save: (id: string | undefined, input: SaveLegalDocumentInput) =>
    id
      ? apiPut<LegalDocumentDto>(`${DOCUMENTS}/${id}`, input)
      : apiPost<LegalDocumentDto>(DOCUMENTS, input),
  delete: (id: string) => apiDelete(`${DOCUMENTS}/${id}`),
  swap: (id: string, otherDocumentId: string) =>
    apiPost<LegalDocumentsDto>(`${DOCUMENTS}/${id}/swap-sort`, { otherDocumentId }),
};
