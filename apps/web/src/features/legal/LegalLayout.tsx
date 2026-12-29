import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { AppLogo } from '@/components/layout/AppLogo';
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
    <div className="min-h-svh bg-workspace">
      <header className="border-b border-rail-rule bg-rail text-rail-foreground">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-1 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <AppLogo isOnDark className="h-9 w-auto max-w-28" starClassName="size-8 shrink-0" />
            <p className="min-w-0 text-sm font-semibold wrap-anywhere">{config.appTitle}</p>
          </div>
          <Link
            to="/auth"
            className="inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-rail-focus"
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
            {t('common.backToLogin')}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}
