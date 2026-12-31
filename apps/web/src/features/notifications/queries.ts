import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationSettingsGateway } from './gateway';

const KEY = ['notification-settings'];

export const useNotificationSettings = () =>
  useQuery({ queryKey: KEY, queryFn: notificationSettingsGateway.get });

export function useSaveNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationSettingsGateway.save,
    onSuccess: (settings) => queryClient.setQueryData(KEY, settings),
  });
}
