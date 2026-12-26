import type { ModuleKey, Permission } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { isModuleHidden } from '@/lib/modules';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { user, isLoading, error, refetchUser } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        <Skeleton className="h-12 w-1/3" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-6">
        <Alert variant="error">{errorMessage(error)}</Alert>
        <Button onClick={() => void refetchUser()}>{t('common.retry')}</Button>
      </div>
    );
  }

  if (!user) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/auth?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  return <>{children}</>;
}

/** For pages that need at least one of these permissions. The server checks every request too. */
export function RequirePermission({
  anyOf,
  children,
}: {
  anyOf: readonly Permission[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();

  if (!anyOf.some(can)) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>{t('modules.adminRequiredTitle')}</CardTitle>
          <CardDescription>{t('modules.adminRequiredDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/dashboard" className={buttonVariants({ variant: 'default' })}>
            {t('common.backToDashboard')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}

export function RequireModuleEnabled({
  moduleKey,
  children,
}: {
  moduleKey: ModuleKey;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();

  if (isModuleHidden(config, moduleKey)) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>{t('modules.disabledModuleTitle')}</CardTitle>
          <CardDescription>{t('modules.disabledModuleDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/dashboard" className={buttonVariants({ variant: 'default' })}>
            {t('common.backToDashboard')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
