import { type AuthUser, formatUserOrigin } from '@ga-app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, LogOut, Mail, Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { apiPut } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { BadgesSection } from './BadgesSection';
import { ThemeChoice } from './ThemeChoice';

export function ProfilePage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { config } = usePublicConfig();
  const navigate = useNavigate();

  if (!user) return null;

  const origin = formatUserOrigin(
    { country: user.country, section: user.section },
    config.usersOriginDisplay,
  );

  const handleLogout = async () => {
    await logout();
    navigate('/auth', { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {user.firstName} {user.lastName}
          </h1>
          {origin && <p className="mt-1 text-sm text-muted-foreground">{origin}</p>}
        </div>
        <Button variant="outline" onClick={() => void handleLogout()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t('common.signOut')}
        </Button>
      </div>

      {!config.hideBadges && <BadgesSection />}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('profile.accountDetails')}</CardTitle>
            <CardDescription>{config.appTitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-border pb-2">
                <dt className="text-muted-foreground">{t('profile.username')}</dt>
                <dd className="font-mono font-medium text-foreground">{user.id}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-border pb-2">
                <dt className="text-muted-foreground">{t('profile.email')}</dt>
                <dd className="font-medium text-foreground">{user.email || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-border pb-2">
                <dt className="text-muted-foreground">{t('profile.section')}</dt>
                <dd className="font-medium text-foreground">{user.section || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{t('profile.country')}</dt>
                <dd className="font-medium text-foreground">{user.country || '—'}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <PreferencesCard enabled={user.emailNotificationsEnabled} />
          <Card>
            <CardHeader>
              <CardTitle>{t('profile.privileges')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {user.isAdmin && <Badge variant="default">{t('profile.adminBadge')}</Badge>}
                {user.isDashboardManager && (
                  <Badge variant="outline">{t('profile.dashboardManagerBadge')}</Badge>
                )}
                {user.isOpportunitiesManager && (
                  <Badge variant="outline">{t('profile.opportunitiesManagerBadge')}</Badge>
                )}
                {user.permissions.length === 0 && (
                  <Badge variant="secondary">{t('profile.memberBadge')}</Badge>
                )}
              </div>
              {!user.isAdmin && user.permissions.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {user.permissions.map((permission) => (
                    <li key={permission}>{t(`permissions.${permission}.label`)}</li>
                  ))}
                </ul>
              )}

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('profile.mappedRoles')}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {user.appRoles.length > 0 ? (
                    user.appRoles.map((role) => (
                      <Badge key={role} variant="secondary">
                        {t(`roles.${role}`)}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      {t('profile.noMappedRoles')}
                    </span>
                  )}
                </div>
                {user.roles.length > 0 && (
                  <p className="mt-2 break-words text-xs text-muted-foreground">
                    {t('profile.rolesInEsnAccounts', { roles: user.roles.join(', ') })}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('profile.myData')}</CardTitle>
              <CardDescription>{t('profile.myDataText')}</CardDescription>
            </CardHeader>
            <CardContent>
              <a
                href={apiUrl('/users/me/data')}
                download
                className={buttonVariants({ variant: 'outline' })}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('profile.downloadMyData')}
              </a>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('profile.supportAndLegal')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-4 text-sm">
              {config.supportEmail && (
                <a
                  href={`mailto:${config.supportEmail}`}
                  className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {t('profile.sendFeedback')}
                </a>
              )}
              {config.privacyPolicyUrl && (
                <a
                  href={config.privacyPolicyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {t('auth.privacyPolicy')}
                </a>
              )}
              <Link
                to="/legal"
                className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn-cyan-text underline-offset-4 hover:underline"
              >
                <Scale className="h-4 w-4" aria-hidden="true" />
                {t('nav.legal')}
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function PreferencesCard({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (emailNotificationsEnabled: boolean) =>
      apiPut<AuthUser>('/users/me/preferences', { emailNotificationsEnabled }),
    onSuccess: (user) => queryClient.setQueryData(['auth', 'me'], user),
    onError: (err) => notify(errorMessage(err), 'error'),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('profile.preferences')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <ThemeChoice />
        <div className="space-y-1">
          <div className="flex min-h-11 items-center gap-3">
            <Switch
              id="profile-emails"
              checked={save.isPending ? save.variables : enabled}
              disabled={save.isPending}
              onCheckedChange={(checked) => save.mutate(checked)}
            />
            <Label htmlFor="profile-emails">{t('profile.emailNotifications')}</Label>
          </div>
          <p className="text-xs text-muted-foreground">{t('profile.emailNotificationsHint')}</p>
        </div>
      </CardContent>
    </Card>
  );
}
