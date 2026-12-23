import type { Permission } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ActivityLogPanel } from '@/features/activity';
import { RehearsalSettings } from '@/features/rehearsal';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAdminConfig } from './api';
import { AssemblyRulesTab } from './tabs/AssemblyRulesTab';
import { BadgesTab } from './tabs/BadgesTab';
import { CategoriesTab } from './tabs/CategoriesTab';
import { EmailTemplatesTab } from './tabs/EmailTemplatesTab';
import { EventsTab } from './tabs/EventsTab';
import { GeneralBrandingTab } from './tabs/GeneralBrandingTab';
import { ModulesFeaturesTab } from './tabs/ModulesFeaturesTab';
import { OrganisationsTab } from './tabs/OrganisationsTab';
import { PermissionRolesTab } from './tabs/PermissionRolesTab';
import { PrivacyTab } from './tabs/PrivacyTab';
import { RolesAccessTab } from './tabs/RolesAccessTab';

const TABS = [
  'general',
  'modules',
  'assembly',
  'access',
  'roles',
  'emails',
  'categories',
  'events',
  'organisations',
  'badges',
  'privacy',
  'rehearsal',
  'activity',
] as const;
type ConfigTabKey = (typeof TABS)[number];

const PERMISSION_OF: Partial<Record<ConfigTabKey, Permission>> = {
  emails: 'emails.manage',
  categories: 'categories.manage',
  events: 'categories.manage',
  organisations: 'organisations.manage',
  badges: 'badges.manage',
  rehearsal: 'rehearsal.manage',
  activity: 'activity.view',
};

/** Administrators see everything; others only the parts their roles are for. */
export function ConfigurationsPage() {
  const { t } = useTranslation();
  const { isAdmin, can } = useAuth();
  const { config } = usePublicConfig();
  const { section } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabs = TABS.filter((key) => {
    if (key === 'rehearsal' && IS_REHEARSAL) return false;
    if (key === 'badges' && config.hideBadges) return false;
    const permission = PERMISSION_OF[key];
    return permission ? can(permission) : isAdmin;
  });
  const wanted = searchParams.get('tab') ?? section;
  const activeTab = tabs.find((key) => key === wanted) ?? tabs[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('configurations.title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('configurations.subtitle')}</p>
      </div>

      <Tabs
        value={activeTab ?? ''}
        onValueChange={(tab) => setSearchParams({ tab }, { replace: true })}
      >
        <TabsList>
          {tabs.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`configurations.tabs.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {activeTab && (
          <TabsContent value={activeTab}>
            <TabBody tab={activeTab} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function TabBody({ tab }: { tab: ConfigTabKey }) {
  switch (tab) {
    case 'emails':
      return <EmailTemplatesTab />;
    case 'categories':
      return <CategoriesTab />;
    case 'events':
      return <EventsTab />;
    case 'organisations':
      return <OrganisationsTab />;
    case 'badges':
      return <BadgesTab />;
    case 'rehearsal':
      return <RehearsalSettings />;
    case 'roles':
      return <PermissionRolesTab />;
    case 'activity':
      return <ActivityLogPanel />;
    default:
      return <AdminTab tab={tab} />;
  }
}

function AdminTab({ tab }: { tab: 'general' | 'modules' | 'assembly' | 'access' | 'privacy' }) {
  const { data: config, isLoading, error } = useAdminConfig();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (!config) {
    return <Alert variant="error">{error?.message ?? 'Failed to load configurations.'}</Alert>;
  }
  switch (tab) {
    case 'general':
      return <GeneralBrandingTab config={config} />;
    case 'modules':
      return <ModulesFeaturesTab config={config} />;
    case 'assembly':
      return <AssemblyRulesTab config={config} />;
    case 'access':
      return <RolesAccessTab config={config} />;
    case 'privacy':
      return <PrivacyTab config={config} />;
  }
}
