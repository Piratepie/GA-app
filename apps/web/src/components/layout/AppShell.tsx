import { useQuery } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { NotificationsLink } from '@/components/notifications/NotificationsLink';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isPushOn } from '@/lib/push';
import { PUSH_STATUS, useUserSse } from '@/lib/useUserSse';
import { MoreMenu } from './MoreMenu';
import { getVisibleNavItems, LAPTOP_PLACES, PHONE_PLACES, splitNavItems } from './navRegistry';
import { sectionColor } from './sectionColor';

export function AppShell() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { config, getLogoUrl } = usePublicConfig();
  const navigate = useNavigate();
  const color = sectionColor(useLocation().pathname);

  useUserSse();
  // On every start, so that a shared device forgets who used it before.
  useQuery({ queryKey: PUSH_STATUS, queryFn: isPushOn, retry: false });

  if (!user) return null;

  const visibleNav = getVisibleNavItems(config, user);
  const laptop = splitNavItems(visibleNav, LAPTOP_PLACES);
  const phone = splitNavItems(visibleNav, PHONE_PLACES);
  const logoUrl = getLogoUrl(false, true);

  const handleLogout = async () => {
    await logout();
    navigate('/auth', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:pl-3">
      <div
        className={cn('fixed inset-y-0 left-0 z-40 hidden w-3 lg:block', color)}
        aria-hidden="true"
      />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        {t('common.skipToContent')}
      </a>

      <header className="sticky top-(--rehearsal-bar,0px) z-30 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className={cn('h-1.5 w-full lg:hidden', color)} aria-hidden="true" />
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <Link
            to="/dashboard"
            className="flex min-h-11 min-w-0 items-center gap-3 rounded-lg pr-2"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={config.appTitle}
                className="h-10 w-auto max-w-32 shrink-0 object-contain"
              />
            ) : (
              <EsnBrandMark className="h-9 w-9 shrink-0" />
            )}
            <span className="truncate font-display text-lg font-semibold text-foreground">
              {config.appTitle}
            </span>
          </Link>

          <nav aria-label={t('nav.primaryNavLabel')} className="hidden items-center gap-1 lg:flex">
            {laptop.bar.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.key}
                  to={item.path}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors xl:px-3',
                      isActive
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-foreground hover:bg-surface',
                    )
                  }
                >
                  <Icon className="hidden h-4 w-4 shrink-0 xl:block" aria-hidden="true" />
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              );
            })}
            <MoreMenu items={laptop.more} variant="laptop" />
          </nav>

          <div className="flex items-center gap-2">
            <NotificationsLink />
            <NavLink
              to="/profile"
              title={t('nav.profile')}
              className={({ isActive }) =>
                cn(
                  'flex h-11 w-11 items-center justify-center rounded-lg hover:bg-surface',
                  isActive && 'ring-2 ring-primary ring-inset',
                )
              }
            >
              <Avatar name={`${user.firstName} ${user.lastName}`} />
              <span className="sr-only">{t('nav.profile')}</span>
            </NavLink>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleLogout()}
              className="min-h-11 whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                {t('common.signOut')}
              </span>
            </Button>
          </div>
        </div>
      </header>

      {user.isBanned && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4">
          <Alert variant="warning">{t('auth.bannedBanner')}</Alert>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 lg:pb-10"
      >
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Outlet />
        </Suspense>
      </main>

      <nav
        aria-label={t('nav.mobileNavLabel')}
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-border bg-background px-1 py-1 lg:hidden"
      >
        {phone.bar.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.key}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 min-w-11 flex-auto flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-medium transition-colors',
                  isActive ? 'bg-primary text-primary-foreground font-semibold' : 'text-foreground',
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{t(item.shortLabelKey ?? item.labelKey)}</span>
            </NavLink>
          );
        })}
        <MoreMenu items={phone.more} variant="phone" />
      </nav>
    </div>
  );
}
