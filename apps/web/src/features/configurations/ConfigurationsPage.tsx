import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAdminConfig } from './api';
import { BadgesTab } from './tabs/BadgesTab';
import { CategoriesTab } from './tabs/CategoriesTab';
import { EmailTemplatesTab } from './tabs/EmailTemplatesTab';
import { EventsTab } from './tabs/EventsTab';
import { GeneralBrandingTab } from './tabs/GeneralBrandingTab';
import { ModulesFeaturesTab } from './tabs/ModulesFeaturesTab';
import { PrivacyTab } from './tabs/PrivacyTab';
import { RolesAccessTab } from './tabs/RolesAccessTab';

const VALID_TABS = [
  'general',
  'modules',
  'access',
  'emails',
  'categories',
  'events',
  'badges',
  'privacy',
] as const;
type ConfigTabKey = (typeof VALID_TABS)[number];

function resolveTab(raw: string | null | undefined): ConfigTabKey {
  if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
    return raw as ConfigTabKey;
  }
  return 'general';
}

export function ConfigurationsPage() {
  const { t } = useTranslation();
  const { section } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const adminConfigQuery = useAdminConfig();

  const activeTab = resolveTab(searchParams.get('tab') ?? section);

  const handleTabChange = (nextTab: string) => {
    const resolved = resolveTab(nextTab);
    setSearchParams({ tab: resolved }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('configurations.title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('configurations.subtitle')}</p>
      </div>

      {adminConfigQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : adminConfigQuery.error || !adminConfigQuery.data ? (
        <Alert variant="error">
          {adminConfigQuery.error?.message ?? 'Failed to load configurations.'}
        </Alert>
      ) : (
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList>
            <TabsTrigger value="general">{t('configurations.tabs.general')}</TabsTrigger>
            <TabsTrigger value="modules">{t('configurations.tabs.modules')}</TabsTrigger>
            <TabsTrigger value="access">{t('configurations.tabs.access')}</TabsTrigger>
            <TabsTrigger value="emails">{t('configurations.tabs.emails')}</TabsTrigger>
            <TabsTrigger value="categories">{t('configurations.tabs.categories')}</TabsTrigger>
            <TabsTrigger value="events">{t('configurations.tabs.events')}</TabsTrigger>
            {!adminConfigQuery.data.hideBadges && (
              <TabsTrigger value="badges">{t('configurations.tabs.badges')}</TabsTrigger>
            )}
            <TabsTrigger value="privacy">{t('configurations.tabs.privacy')}</TabsTrigger>
          </TabsList>

          <TabsContent value="general">
            <GeneralBrandingTab config={adminConfigQuery.data} />
          </TabsContent>
          <TabsContent value="modules">
            <ModulesFeaturesTab config={adminConfigQuery.data} />
          </TabsContent>
          <TabsContent value="access">
            <RolesAccessTab config={adminConfigQuery.data} />
          </TabsContent>
          <TabsContent value="emails">
            <EmailTemplatesTab />
          </TabsContent>
          <TabsContent value="categories">
            <CategoriesTab />
          </TabsContent>
          <TabsContent value="events">
            <EventsTab />
          </TabsContent>
          {!adminConfigQuery.data.hideBadges && (
            <TabsContent value="badges">
              <BadgesTab />
            </TabsContent>
          )}
          <TabsContent value="privacy">
            <PrivacyTab config={adminConfigQuery.data} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
