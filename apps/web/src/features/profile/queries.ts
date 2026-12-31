import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { profileGateway } from './gateway';

const MY_BADGES = ['badges', 'mine'];

export const useMyBadges = () =>
  useQuery({ queryKey: MY_BADGES, queryFn: profileGateway.myBadges, staleTime: 0 });

export const useAllBadges = () =>
  useQuery({ queryKey: ['badges', 'all'], queryFn: profileGateway.allBadges });

/** So that the celebration shows once. */
export function useMarkBadgeSeen(badgeId: string): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    profileGateway
      .openBadge(badgeId)
      .then(() => queryClient.invalidateQueries({ queryKey: MY_BADGES }))
      .catch(() => {
        // It stays marked as new, which is harmless
      });
  }, [badgeId, queryClient]);
}

export function useSaveEmailPreference() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: profileGateway.setEmailNotifications,
    onSuccess: (user) => queryClient.setQueryData(['auth', 'me'], user),
  });
}
