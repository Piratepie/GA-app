import type { UserListItem } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { apiGet } from '@/lib/api';

function roleOrCountry(user: UserListItem): string {
  if (user.isAdmin) return 'Admin';
  if (user.isDashboardManager) return 'Dash Mgr';
  if (user.isOpportunitiesManager) return 'Opp Mgr';
  if (user.isBanned) return 'Banned';
  return user.country;
}

/** Test accounts for local development, folded away so that the page looks as it does for members. */
export function DevLogin({
  onChoose,
  isPending,
}: {
  onChoose: (userId: string) => void;
  isPending: boolean;
}) {
  const { t } = useTranslation();
  const usersQuery = useQuery<{ users: UserListItem[] }, Error>({
    queryKey: ['auth', 'dev', 'users'],
    queryFn: () => apiGet<{ users: UserListItem[] }>('/auth/dev/users'),
  });

  return (
    <details className="mt-8 border-t border-border">
      <summary className="flex min-h-12 cursor-pointer items-center">
        <h2 className="font-sans text-sm font-semibold">{t('auth.devLoginTitle')}</h2>
      </summary>
      <p className="text-sm text-muted-foreground">{t('auth.devLoginHint')}</p>
      <ul className="mt-3 divide-y divide-border">
        {(usersQuery.data?.users ?? []).map((user) => (
          <li key={user.id}>
            <Button
              variant="ghost"
              disabled={isPending}
              onClick={() => onChoose(user.id)}
              className="w-full justify-between px-2 text-left"
            >
              <span className="truncate">
                {user.firstName} {user.lastName}{' '}
                <span className="font-normal text-muted-foreground">({user.id})</span>
              </span>
              <span className="shrink-0 font-normal text-muted-foreground">
                {roleOrCountry(user)}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
