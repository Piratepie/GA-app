import { type AuthUser, formatUserOrigin, type Permission } from '@ga-app/shared';
import { Download, ExternalLink, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Columns } from '@/components/layout/Columns';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Facts } from '@/components/ui/facts';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { InstallRow } from '@/features/install';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { BadgesSection } from './BadgesSection';
import { useSaveEmailPreference } from './queries';

export function ProfilePage() {
  const { user } = useAuth();
  const { config } = usePublicConfig();
  if (!user) return null;

  const name = `${user.firstName} ${user.lastName}`;
  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex items-center gap-4 sm:gap-6">
        <Avatar name={name} className="size-16 text-xl sm:size-24 sm:text-3xl" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={name}
            intro={formatUserOrigin(
              { country: user.country, section: user.section },
              config.usersOriginDisplay,
            )}
          >
            <RoleBadges user={user} />
          </PageHeader>
        </div>
      </div>
      <AccountFacts user={user} />
      {/* On a phone the own settings come first, so that nobody has to pass the badges. */}
      <Columns
        side="start"
        aside={
          <>
            <Preferences enabled={user.emailNotificationsEnabled} />
            {!user.isAdmin && user.permissions.length > 0 && <Privileges user={user} />}
            <MyData />
            {(config.privacyPolicyUrl || config.supportEmail) && <Help />}
          </>
        }
      >
        {!config.hideBadges && <BadgesSection />}
      </Columns>
    </div>
  );
}

function RoleBadges({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  // “Anybody on local level” and similar groups only help select participants.
  const teams = user.appRoles.filter((role) => !role.endsWith('_LEVEL'));
  const isHelper = (permission: Permission) =>
    !user.isAdmin && user.permissions.includes(permission);
  return (
    <div className="flex flex-wrap gap-2 empty:hidden">
      {user.isAdmin && <Badge variant="default">{t('profile.adminBadge')}</Badge>}
      {isHelper('dashboard.manage') && <Badge>{t('profile.dashboardManagerBadge')}</Badge>}
      {isHelper('opportunities.manage') && <Badge>{t('profile.opportunitiesManagerBadge')}</Badge>}
      {user.permissions.length === 0 && <Badge>{t('profile.memberBadge')}</Badge>}
      {teams.map((role) => (
        <Badge key={role}>{t(`roles.${role}`)}</Badge>
      ))}
    </div>
  );
}

function AccountFacts({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const facts = {
    email: user.email,
    username: user.id,
    section: user.section,
    country: user.country,
    esnRoles: user.roles.join(', '),
  };
  return (
    <section aria-label={t('profile.account')} className="space-y-3">
      <Facts
        facts={(['email', 'username', 'section', 'country', 'esnRoles'] as const).map((field) => [
          t(`profile.${field}`),
          facts[field] || '—',
        ])}
        className="*:last:col-span-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.5fr)] lg:*:last:col-span-1"
      />
      <p className="text-sm text-muted-foreground">{t('profile.accountSource')}</p>
    </section>
  );
}

function Privileges({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  return (
    <Section title={t('profile.privileges')}>
      <ul className="list-disc space-y-1 ps-5 text-sm">
        {user.permissions.map((permission) => (
          <li key={permission}>{t(`permissions.${permission}.label`)}</li>
        ))}
      </ul>
    </Section>
  );
}

function MyData() {
  const { t } = useTranslation();
  return (
    <Section title={t('profile.myData')}>
      <p className="text-sm text-muted-foreground">{t('profile.myDataText')}</p>
      <a
        href={apiUrl('/users/me/data')}
        download
        className={buttonVariants({ variant: 'outline', className: 'w-full' })}
      >
        <Download className="size-4" aria-hidden="true" />
        {t('profile.downloadMyData')}
      </a>
    </Section>
  );
}

function Help() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const className = buttonVariants({ variant: 'outline', className: 'w-full' });
  return (
    <Section title={t('profile.help')}>
      {config.supportEmail && (
        <a href={`mailto:${config.supportEmail}`} className={className}>
          <Mail className="size-4" aria-hidden="true" />
          {t('profile.sendFeedback')}
        </a>
      )}
      {config.privacyPolicyUrl && (
        <a
          href={config.privacyPolicyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          {t('auth.privacyPolicy')}
        </a>
      )}
    </Section>
  );
}

function Preferences({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const save = useSaveEmailPreference();

  return (
    <Section title={t('profile.preferences')}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
        <Label htmlFor="profile-emails">{t('profile.emailNotifications')}</Label>
        <Switch
          id="profile-emails"
          checked={save.isPending ? save.variables : enabled}
          disabled={save.isPending}
          aria-describedby="profile-email-hint"
          className="before:absolute before:-inset-y-2 before:inset-x-0"
          onCheckedChange={(checked) => save.mutate(checked, { onError: notifyError })}
        />
        <p id="profile-email-hint" className="col-span-2 text-sm text-muted-foreground">
          {t('profile.emailNotificationsHint')}
        </p>
      </div>
      <InstallRow text={t('install.profile')} />
    </Section>
  );
}
