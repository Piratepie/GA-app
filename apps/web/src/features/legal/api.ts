import type { LegalDocumentDto, LegalDocumentsDto, SaveLegalDocumentInput } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const LEGAL = ['legal-documents'] as const;

// Only administrators get the drafts, so what was fetched before signing in is not theirs.

export function useLegalDocuments() {
  const { isAdmin } = useAuth();
  return useQuery({
    queryKey: [...LEGAL, 'list', isAdmin],
    queryFn: () => apiGet<LegalDocumentsDto>('/legal-documents'),
  });
}

export function useLegalDocument(id: string) {
  const { isAdmin } = useAuth();
  return useQuery({
    queryKey: [...LEGAL, 'detail', id, isAdmin],
    queryFn: () => apiGet<LegalDocumentDto>(`/legal-documents/${id}`),
  });
}

function useLegalMutation<TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation<TOutput, Error, TInput>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LEGAL }),
  });
}

export function useSaveLegalDocument(id: string | undefined) {
  return useLegalMutation((input: SaveLegalDocumentInput) =>
    id
      ? apiPut<LegalDocumentDto>(`/legal-documents/${id}`, input)
      : apiPost<LegalDocumentDto>('/legal-documents', input),
  );
}

export function useDeleteLegalDocument() {
  return useLegalMutation((id: string) => apiDelete(`/legal-documents/${id}`));
}

export function useSwapLegalDocuments() {
  return useLegalMutation(({ id, otherDocumentId }: { id: string; otherDocumentId: string }) =>
    apiPost<LegalDocumentsDto>(`/legal-documents/${id}/swap-sort`, { otherDocumentId }),
  );
}
