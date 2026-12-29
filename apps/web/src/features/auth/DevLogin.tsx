import type { UserListItem } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { AuthErrorAlert } from './AuthErrorAlert';
import { useDevAccounts } from './queries';

function roleOrCountry(user: UserListItem): string {
  if (user.isAdmin) return 'Admin';
  if (user.isDashboardManager) return 'Dash Mgr';
  if (user.isOpportunitiesManager) return 'Opp Mgr';
  if (user.isBanned) return 'Banned';
  return user.country;
}

type DevLoginProps = {
  onChoose: (userId: string) => void;
  isPending: boolean;
  errorCode: string | null;
  supportEmail: string;
};

export function DevLogin(props: DevLoginProps) {
  const { t } = useTranslation();
  return (
    <DetailDialog
      title={t('auth.devLoginTitle')}
      description={t('auth.devLoginHint')}
      className="mt-4 md:mt-8"
    >
      <DevAccounts {...props} />
    </DetailDialog>
  );
}

function DevAccounts({ onChoose, isPending, errorCode, supportEmail }: DevLoginProps) {
  const usersQuery = useDevAccounts();

  if (!usersQuery.data) return <NotLoaded error={usersQuery.error} className="h-24" />;

  return (
    <>
      {errorCode && <AuthErrorAlert code={errorCode} supportEmail={supportEmail} />}
      <ul>
        {usersQuery.data.users.map((user) => (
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
    </>
  );
}
