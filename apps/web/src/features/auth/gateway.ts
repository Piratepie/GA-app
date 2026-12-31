import type { AuthUser, UserListItem } from '@ga-app/shared';
import { apiGet, apiPost } from '@/lib/api';

/** The accounts to try the app with. The server only has them outside production. */
export const devAccountsGateway = {
  list: () => apiGet<{ users: UserListItem[] }>('/auth/dev/users'),
  signIn: (userId: string) => apiPost<AuthUser>('/auth/dev/login', { userId }),
};
