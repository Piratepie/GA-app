import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { devAccountsGateway } from './gateway';

export function useDevAccounts() {
  return useQuery({ queryKey: ['auth', 'dev', 'users'], queryFn: devAccountsGateway.list });
}

export function useDevLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: devAccountsGateway.signIn,
    onSuccess: (user) => queryClient.setQueryData(['auth', 'me'], user),
  });
}
