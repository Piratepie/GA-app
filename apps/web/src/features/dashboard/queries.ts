import type { SaveUsefulLinkInput } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useChange } from '@/lib/useChange';
import { linksGateway } from './gateway';

const LINKS = ['useful-links'];

export const useUsefulLinks = () => useQuery({ queryKey: LINKS, queryFn: linksGateway.list });

export const useSaveLink = (id: string | undefined) =>
  useChange([LINKS], (input: SaveUsefulLinkInput) => linksGateway.save(id, input));

export const useDeleteLink = () => useChange([LINKS], linksGateway.delete);

export const useSwapLink = (id: string) =>
  useChange([LINKS], (otherId: string) => linksGateway.swap(id, otherId));
