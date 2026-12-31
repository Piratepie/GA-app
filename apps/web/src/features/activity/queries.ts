import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { activityGateway } from './gateway';

export function useActivity(query: string) {
  return useQuery({
    queryKey: ['activity', query],
    queryFn: () => activityGateway.list(query),
    placeholderData: keepPreviousData,
  });
}

/** Works out the whole log again, so only when somebody asks for it. */
export const useCheckActivity = () => useMutation({ mutationFn: activityGateway.check });
