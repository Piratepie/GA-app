import type { RegisterVoteInput, SavePastDecisionPayload } from '@ga-app/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useChange } from '@/lib/useChange';
import { decisionsGateway } from './gateway';

const KEY = ['decisions'];

export function useDecisions(filter: Record<string, string>) {
  return useQuery({
    queryKey: [...KEY, 'list', filter],
    queryFn: () => decisionsGateway.list(filter),
    // The filters stay in place while the next list is on its way.
    placeholderData: keepPreviousData,
  });
}

export function useDecision(id: string) {
  return useQuery({ queryKey: [...KEY, 'one', id], queryFn: () => decisionsGateway.get(id) });
}

/** Without an id it is a new one. */
export const useSaveDecision = (id?: string) =>
  useChange([KEY], (input: SavePastDecisionPayload) => decisionsGateway.save(id, input));

// Not the decision itself: its page is still open and would ask for it again.
export const useDeleteDecision = (id: string) =>
  useChange([[...KEY, 'list']], () => decisionsGateway.delete(id));

export const useUpdateRegisterVote = (id: string) =>
  useChange([KEY], (input: RegisterVoteInput) => decisionsGateway.updateVote(id, input));

export const useImportDecisions = () => useChange([KEY], decisionsGateway.import);
