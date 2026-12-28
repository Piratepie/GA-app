import type { RegionDto, RegionListDto, SaveRegionInput } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';

const KEY = ['regions'];

export const useRegions = () =>
  useQuery({ queryKey: KEY, queryFn: () => apiGet<RegionListDto>('/regions') });

function useRegionMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation<TResult, Error, TInput>({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export const useSaveRegion = (id: string | null) =>
  useRegionMutation((input: SaveRegionInput) =>
    id ? apiPut<RegionDto>(`/regions/${id}`, input) : apiPost<RegionDto>('/regions', input),
  );

export const useDeleteRegion = () =>
  useRegionMutation((id: string) => apiDelete<void>(`/regions/${id}`));
