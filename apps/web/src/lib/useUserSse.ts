import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { apiUrl } from '@/lib/basePath';
import { useAuth } from './AuthContext';
import { useEventSource } from './useEventSource';

const CONFIG: QueryKey = ['configurations'];
const ME: QueryKey = ['auth', 'me'];
const VOTING: QueryKey = ['voting'];

/** Which cached data each personal event makes out of date. */
const INVALIDATED_BY: Record<string, QueryKey[]> = {
  'config.updated': [CONFIG],
  'user.updated': [ME],
  'voting.session.started': [VOTING],
  'voting.session.updated': [VOTING],
  'voting.ticket.reassigned': [VOTING],
};

export function useUserSse(): void {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const invalidate = (keys: QueryKey[]) => {
    for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
  };

  useEventSource(
    isAuthenticated ? apiUrl('/sse/user') : null,
    Object.fromEntries(
      Object.entries(INVALIDATED_BY).map(([event, keys]) => [event, () => invalidate(keys)]),
    ),
    () => invalidate([CONFIG, ME, VOTING]),
  );
}
