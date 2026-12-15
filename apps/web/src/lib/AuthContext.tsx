import type { AuthUser } from '@ga-app/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext } from 'react';
import { ApiError, apiGet, apiPost } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isDashboardManager: boolean;
  isOpportunitiesManager: boolean;
  logout: () => Promise<void>;
  refetchUser: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const query = useQuery<AuthUser | null, Error>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        return await apiGet<AuthUser>('/auth/me');
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
  });

  const logout = useCallback(async () => {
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
        isDashboardManager: Boolean(user?.isAdmin || user?.isDashboardManager),
        isOpportunitiesManager: Boolean(user?.isAdmin || user?.isOpportunitiesManager),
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
