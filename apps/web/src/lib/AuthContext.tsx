import type { AuthUser, Permission } from '@ga-app/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext } from 'react';
import { apiGet, apiPost } from './api';
import { switchPushOff } from './push';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** Whether any role of the user allows this. Administrators can do everything. */
  can: (permission: Permission) => boolean;
  logout: () => Promise<void>;
  refetchUser: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const query = useQuery<AuthUser | null, Error>({
    queryKey: ['auth', 'me'],
    queryFn: async () => (await apiGet<{ user: AuthUser | null }>('/auth/session')).user,
    retry: false,
  });

  const logout = useCallback(async () => {
    // Nobody who uses this device later reads the notifications of this person.
    await switchPushOff().catch(() => undefined);
    try {
      await apiPost('/auth/logout');
    } finally {
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.removeQueries({
        predicate: (q) => q.queryKey[0] !== 'configurations' || q.queryKey[1] !== 'public',
      });
    }
  }, [queryClient]);

  const user = query.data ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: query.isLoading,
        isAuthenticated: user !== null,
        isAdmin: Boolean(user?.isAdmin),
        can: (permission) => user?.permissions.includes(permission) ?? false,
        logout,
        refetchUser: () => query.refetch(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
