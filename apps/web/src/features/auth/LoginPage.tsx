import { sanitizeReturnTo } from '@ga-app/shared';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { ApiError } from '@/lib/apiError';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AuthErrorAlert } from './AuthErrorAlert';
import { AuthLayout } from './AuthLayout';
import { DevLogin } from './DevLogin';
import { useDevLogin } from './queries';

const errorCodeOf = (error: Error) => (error instanceof ApiError ? error.code : 'ERROR');

export function LoginPage() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { config } = usePublicConfig();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const returnTo = sanitizeReturnTo(searchParams.get('returnTo'));
  const urlErrorCode = searchParams.get('error');

  const devLogin = useDevLogin();

  if (isAuthenticated) {
    return <Navigate to={returnTo} replace />;
  }

  const loginHref = (protocol: 'cas' | 'oauth') =>
    apiUrl(`/auth/${protocol}/login?returnTo=${encodeURIComponent(returnTo)}`);

  return (
    <AuthLayout title={config.appTitle} intro={config.appSubtitle}>
      <div className="space-y-5">
        {urlErrorCode && <AuthErrorAlert code={urlErrorCode} supportEmail={config.supportEmail} />}

        <div className="space-y-3">
          <a
            href={loginHref(config.authProviders.oauth ? 'oauth' : 'cas')}
            aria-describedby="sign-in-hint"
            className={cn(buttonVariants({ size: 'lg' }), 'min-h-12 w-full justify-between px-4')}
          >
            {t('auth.signInWithCas')}
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </a>
          <p id="sign-in-hint" className="text-sm text-muted-foreground">
            {t('auth.signInHint')}
          </p>
          {config.authProviders.oauth && (
            <a href={loginHref('cas')} className={cn(buttonVariants({ variant: 'link' }), 'px-0')}>
              {t('auth.signInWithOlderCas')}
            </a>
          )}
        </div>
      </div>

      {config.authProviders.dev && (
        <DevLogin
          onChoose={(userId) => {
            devLogin.mutate(userId, { onSuccess: () => navigate(returnTo, { replace: true }) });
          }}
          isPending={devLogin.isPending}
          errorCode={devLogin.error && errorCodeOf(devLogin.error)}
          supportEmail={config.supportEmail}
        />
      )}
    </AuthLayout>
  );
}
