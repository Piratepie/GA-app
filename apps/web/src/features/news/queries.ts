import type { SaveCommunicationPayload } from '@ga-app/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useChange } from '@/lib/useChange';
import { newsGateway } from './gateway';

const NEWS = ['communications'];

export function useArticles(filter: Record<string, string>) {
  return useQuery({
    queryKey: [...NEWS, 'list', filter],
    queryFn: () => newsGateway.list(filter),
    placeholderData: keepPreviousData,
  });
}

export function useArticle(id: string) {
  return useQuery({ queryKey: [...NEWS, 'detail', id], queryFn: () => newsGateway.get(id) });
}

export const useSaveArticle = (id: string | undefined) =>
  useChange([NEWS], (input: SaveCommunicationPayload) => newsGateway.save(id, input));

export const useArchiveArticle = (id: string) =>
  useChange([NEWS], (isArchived: boolean) => newsGateway.setArchived(id, isArchived));

// Only the list: the article itself is gone, and the page that shows it is still open
export const useDeleteArticle = (id: string) =>
  useChange([[...NEWS, 'list']], () => newsGateway.delete(id));
