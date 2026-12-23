import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/** Members keep the menu of the app; everybody else reads the same pages without it. */
export function LegalLayout() {
  const { t } = useTranslation();
  const { user, isLoading } = useAuth();
  const { config } = usePublicConfig();

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (user) return <AppShell />;
  return (
    <div className="min-h-screen bg-surface">
      <div className="h-1.5 w-full bg-esn-cyan" aria-hidden="true" />
      <header className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 px-4 pt-4">
        <p className="min-w-0 text-sm font-semibold break-words text-muted-foreground">
          {config.appTitle}
        </p>
        <Link to="/auth" className="inline-flex min-h-11 items-center text-sm underline">
          {t('common.backToLogin')}
        </Link>
      </header>
      <main className="px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
