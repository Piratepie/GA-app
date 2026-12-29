import type { SaveLegalDocumentInput } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { useChange } from '@/lib/useChange';
import { legalGateway } from './gateway';

const LEGAL = ['legal-documents'];

// Only administrators get the drafts, so what was fetched before signing in is not theirs.

export function useLegalDocuments() {
  const { isAdmin } = useAuth();
  return useQuery({ queryKey: [...LEGAL, 'list', isAdmin], queryFn: legalGateway.list });
}

export function useLegalDocument(id: string) {
  const { isAdmin } = useAuth();
  return useQuery({
    queryKey: [...LEGAL, 'detail', id, isAdmin],
    queryFn: () => legalGateway.get(id),
  });
}

export const useSaveLegalDocument = (id: string | undefined) =>
  useChange([LEGAL], (input: SaveLegalDocumentInput) => legalGateway.save(id, input));

export const useDeleteLegalDocument = () => useChange([LEGAL], legalGateway.delete);

export const useSwapLegalDocument = (id: string) =>
  useChange([LEGAL], (otherId: string) => legalGateway.swap(id, otherId));
