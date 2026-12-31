import { useQuery } from '@tanstack/react-query';
import { Suspense, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router';
import { NotificationsLink } from '@/components/notifications/NotificationsLink';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isPushOn } from '@/lib/push';
import { PUSH_STATUS, useUserSse } from '@/lib/useUserSse';
import { AccountMenu } from './AccountMenu';
import { AppLogo } from './AppLogo';
import { MoreMenu } from './MoreMenu';
import { getVisibleNavItems, phonePlaces, splitNavItems } from './navRegistry';
import { ThemeToggle } from './ThemeToggle';
import { WorkspaceNav } from './WorkspaceNav';

function onResize(update: () => void) {
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

function readPhonePlaces(): number {
  const page = document.documentElement;
  return phonePlaces(page.clientWidth, Number.parseFloat(getComputedStyle(page).fontSize));
}

export function AppShell() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { config } = usePublicConfig();
  const places = useSyncExternalStore(onResize, readPhonePlaces);

  useUserSse();
  useQuery({ queryKey: PUSH_STATUS, queryFn: isPushOn, retry: false });

  if (!user) return null;

  const items = getVisibleNavItems(config, user);
  const phone = splitNavItems(items, places);
  const name = `${user.firstName} ${user.lastName}`;
  const brand = (
    <Link to="/dashboard" className="flex min-h-11 min-w-0 items-center gap-2 rounded-control">
      <AppLogo isOnDark className="h-7 w-auto max-w-20 shrink-0" starClassName="size-6 shrink-0" />
      <span className="min-w-0 text-sm leading-tight font-bold tracking-tight wrap-anywhere">
        {config.appTitle}
      </span>
    </Link>
  );
  return (
    <div className="min-h-screen bg-background text-foreground xl:grid xl:grid-cols-[var(--spacing-rail)_minmax(0,1fr)] print:block">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        {t('common.skipToContent')}
      </a>
      <aside className="sticky top-(--rehearsal-bar,0px) hidden h-[calc(100dvh-var(--rehearsal-bar,0px))] self-start overflow-y-auto border-e border-rail-rule bg-rail px-3 pt-3 pb-20 text-rail-foreground xl:block print:hidden [&_:focus-visible]:outline-rail-focus">
        <div className="mb-3 px-2 pb-3">{brand}</div>
        <nav aria-label={t('nav.primaryNavLabel')}>
          <WorkspaceNav items={items} inRail />
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-(--rehearsal-bar,0px) z-30 border-b border-rail-rule bg-rail text-rail-foreground xl:border-e xl:border-b-0 xl:fixed xl:inset-s-0 xl:top-auto xl:bottom-0 xl:w-rail print:hidden [&_:focus-visible]:outline-rail-focus">
          <div className="mx-auto flex min-h-12 items-center justify-between gap-2 ps-4 pe-2 sm:px-7 xl:justify-start xl:px-3 xl:py-2">
            <div className="min-w-0 xl:hidden">{brand}</div>
            <div className="flex shrink-0 items-center gap-1 xl:w-full xl:gap-0">
              <NotificationsLink />
              <ThemeToggle />
              <AccountMenu name={name} />
            </div>
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[84rem] flex-1 px-4 pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-6 xl:pb-6 print:py-0"
        >
          {user.isBanned && (
            <Alert variant="warning" className="mb-4">
              {t('auth.bannedBanner')}
            </Alert>
          )}
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <nav
        aria-label={t('nav.mobileNavLabel')}
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around gap-1 border-t border-rail-rule bg-rail px-2 pt-1 text-rail-foreground [&_:focus-visible]:outline-rail-focus pb-[max(0.25rem,env(safe-area-inset-bottom))] xl:hidden print:hidden"
      >
        {phone.bar.map(({ key, path, labelKey, shortLabelKey, icon: Icon }) => (
          <NavLink
            key={key}
            to={path}
            className={({ isActive }) =>
              cn(
                'group flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center rounded-control px-1 py-0.5 text-[0.8125rem] font-medium',
                isActive
                  ? 'font-semibold text-rail-foreground'
                  : 'text-rail-muted hover:text-rail-foreground',
              )
            }
          >
            <span className="px-3 py-0.5">
              <Icon className="size-[1.125rem] shrink-0" aria-hidden="true" />
            </span>
            <span className="max-w-full truncate">{t(shortLabelKey ?? labelKey)}</span>
          </NavLink>
        ))}
        <MoreMenu items={phone.more} />
      </nav>
    </div>
  );
}
