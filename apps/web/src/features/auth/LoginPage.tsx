import { type AuthUser, sanitizeReturnTo, type UserListItem } from '@ga-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { useAuth } from '@/lib/AuthContext';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AuthErrorAlert } from './AuthErrorAlert';

export function LoginPage() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { config, getLogoUrl } = usePublicConfig();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [devErrorCode, setDevErrorCode] = useState<string | null>(null);

  const returnTo = sanitizeReturnTo(searchParams.get('returnTo'));
  const urlErrorCode = searchParams.get('error');
  const activeError = devErrorCode ?? urlErrorCode;

  const devUsersQuery = useQuery<{ users: UserListItem[] }, Error>({
    queryKey: ['auth', 'dev', 'users'],
    queryFn: () => apiGet<{ users: UserListItem[] }>('/auth/dev/users'),
    enabled: config.authProviders.dev,
  });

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

  const logoUrl = getLogoUrl(false, true);
  const loginHref = (protocol: 'cas' | 'oauth') =>
    `/api/v1/auth/${protocol}/login?returnTo=${encodeURIComponent(returnTo)}`;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <div className="h-1.5 w-full bg-esn-cyan" aria-hidden="true" />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <Card>
          <CardHeader className="items-center text-center">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={config.appTitle}
                className="mb-2 h-16 w-16 rounded-xl object-contain"
              />
            ) : (
              <EsnBrandMark className="mb-2 h-16 w-16" />
            )}
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{config.appTitle}</h1>
            {config.appSubtitle && (
              <CardDescription className="text-center">{config.appSubtitle}</CardDescription>
            )}
          </CardHeader>

          <CardContent className="space-y-5">
            {activeError && (
              <AuthErrorAlert code={activeError} supportEmail={config.supportEmail} />
            )}

            {config.authProviders.oauth && (
              <a
                href={loginHref('oauth')}
                className={cn(buttonVariants({ variant: 'default', size: 'lg' }), 'w-full')}
              >
                <LogIn className="h-5 w-5" aria-hidden="true" />
                {t('auth.signInWithOAuth')}
              </a>
            )}

            <a
              href={loginHref('cas')}
              className={cn(
                buttonVariants({
                  variant: config.authProviders.oauth ? 'outline' : 'default',
                  size: 'lg',
                }),
                'w-full',
              )}
            >
              <LogIn className="h-5 w-5" aria-hidden="true" />
              {t(config.authProviders.oauth ? 'auth.signInWithOlderCas' : 'auth.signInWithCas')}
            </a>

            {config.authProviders.dev && (
              <section
                aria-labelledby="dev-login-heading"
                className="space-y-3 rounded-xl border border-dashed border-input-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle id="dev-login-heading" className="flex items-center gap-1.5 text-sm">
                    <ShieldAlert className="h-4 w-4 text-esn-orange-text" aria-hidden="true" />
                    {t('auth.devLoginTitle')}
                  </CardTitle>
                  <Badge variant="outline">{t('auth.devLoginBadge')}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{t('auth.devLoginHint')}</p>

                <div className="grid gap-2">
                  {(devUsersQuery.data?.users ?? []).map((u) => (
                    <Button
                      key={u.id}
                      variant="outline"
                      size="sm"
                      disabled={devLoginMutation.isPending}
                      onClick={() => devLoginMutation.mutate(u.id)}
                      className="min-h-11 justify-between text-left"
                    >
                      <span className="truncate">
                        <strong>
                          {u.firstName} {u.lastName}
                        </strong>{' '}
                        <span className="text-muted-foreground">({u.id})</span>
                      </span>
                      <span className="ml-2 shrink-0 text-[11px] font-medium text-muted-foreground">
                        {u.isAdmin
                          ? 'Admin'
                          : u.isDashboardManager
                            ? 'Dash Mgr'
                            : u.isOpportunitiesManager
                              ? 'Opp Mgr'
                              : u.isBanned
                                ? 'Banned'
                                : u.country}
                      </span>
                    </Button>
                  ))}
                </div>
              </section>
            )}

            <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
              {config.legalEntityName && <span>{config.legalEntityName}</span>}
              {config.supportEmail && (
                <a
                  href={`mailto:${config.supportEmail}`}
                  className="font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  {t('auth.contactSupport')}
                </a>
              )}
              {config.privacyPolicyUrl && (
                <a
                  href={config.privacyPolicyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  {t('auth.privacyPolicy')}
                </a>
              )}
              <Link
                to="/legal"
                className="font-medium text-esn-cyan-text underline-offset-4 hover:underline"
              >
                {t('nav.legal')}
              </Link>
            </footer>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
