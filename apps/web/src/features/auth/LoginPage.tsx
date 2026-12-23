import { type AuthUser, sanitizeReturnTo } from '@ga-app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { ApiError, apiPost } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AuthErrorAlert } from './AuthErrorAlert';
import { AuthLayout } from './AuthLayout';
import { DevLogin } from './DevLogin';

export function LoginPage() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { config } = usePublicConfig();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [devErrorCode, setDevErrorCode] = useState<string | null>(null);

  const returnTo = sanitizeReturnTo(searchParams.get('returnTo'));
  const urlErrorCode = searchParams.get('error');
  const activeError = devErrorCode ?? urlErrorCode;

  const devLoginMutation = useMutation<AuthUser, Error, string>({
    mutationFn: (userId) => apiPost<AuthUser>('/auth/dev/login', { userId }),
    onSuccess: (user) => {
      setDevErrorCode(null);
      queryClient.setQueryData(['auth', 'me'], user);
      navigate(returnTo, { replace: true });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setDevErrorCode(err.code);
      } else {
        setDevErrorCode('ERROR');
      }
    },
  });

  if (isAuthenticated) {
    return <Navigate to={returnTo} replace />;
  }

  const loginHref = (protocol: 'cas' | 'oauth') =>
    apiUrl(`/auth/${protocol}/login?returnTo=${encodeURIComponent(returnTo)}`);

  return (
    <AuthLayout>
      <h1 className="text-4xl font-bold sm:text-5xl">{config.appTitle}</h1>
      {config.appSubtitle && (
        <p className="mt-3 text-lg text-muted-foreground">{config.appSubtitle}</p>
      )}

      {activeError && (
        <div className="mt-8">
          <AuthErrorAlert code={activeError} supportEmail={config.supportEmail} />
        </div>
      )}

      <a
        href={loginHref(config.authProviders.oauth ? 'oauth' : 'cas')}
        className={cn(buttonVariants({ variant: 'default', size: 'lg' }), 'mt-8 w-full')}
      >
        {t('auth.signInWithCas')}
      </a>
      <p className="mt-3 text-base text-muted-foreground">{t('auth.signInHint')}</p>
      {config.authProviders.oauth && (
        <a href={loginHref('cas')} className={cn(buttonVariants({ variant: 'link' }), 'mt-2 px-0')}>
          {t('auth.signInWithOlderCas')}
        </a>
      )}

      {config.authProviders.dev && (
        <DevLogin
          onChoose={(userId) => devLoginMutation.mutate(userId)}
          isPending={devLoginMutation.isPending}
        />
      )}
    </AuthLayout>
  );
}
