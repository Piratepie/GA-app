import type { Permission } from '@ga-app/shared';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { NotLoaded } from '@/components/ui/not-loaded';
import { ActivityLogPanel } from '@/features/activity';
import { RehearsalSettings } from '@/features/rehearsal';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { QuickSettings } from './QuickSettings';
import { useAdminConfig } from './queries';
import {
  type SettingsArea,
  SettingsNavigation,
  settingsPath,
  type Tool,
} from './SettingsNavigation';
import { SECTION_GROUPS, type SectionKey } from './sections';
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
import { RegionsTab } from './tabs/RegionsTab';
import { RolesAccessTab } from './tabs/RolesAccessTab';

/** Administrators see everything; others only the parts their roles are for. */
export function ConfigurationsPage() {
  const { t } = useTranslation();
  const { isAdmin, can } = useAuth();
  const { config } = usePublicConfig();
  const { section } = useParams();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [openedModules, setOpenedModules] = useState(false);
  const [openedEssentials, setOpenedEssentials] = useState(false);

  const isVisible = (key: SectionKey, permission?: Permission) => {
    if (key === 'rehearsal' && IS_REHEARSAL) return false;
    if (key === 'badges' && config.hideBadges) return false;
    return permission ? can(permission) : isAdmin;
  };
  const areas = SECTION_GROUPS.flatMap(({ key, sections: all }): SettingsArea[] => {
    const tools: Tool[] = key === 'app' && isAdmin ? ['basics'] : [];
    for (const entry of all) {
      if (isVisible(entry.key, 'permission' in entry ? entry.permission : undefined)) {
        tools.push(entry.key);
      }
    }
    return tools.length > 0 ? [{ key, tools }] : [];
  });

  const tools = areas.flatMap((area) => area.tools);
  const wanted = searchParams.get('tab') ?? section;
  const active = tools.find((tool) => tool === wanted) ?? tools[0];
  const canNavigate = tools.length > 1;

  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(active);
  useEffect(() => {
    if (active === 'modules') setOpenedModules(true);
    if (active === 'basics') setOpenedEssentials(true);
    if (shown.current === active) return;
    shown.current = active;
    title.current?.focus({ preventScroll: true });
  }, [active]);

  const searching = search.trim() !== '';
  const clearSearch = () => setSearch('');

  return (
    <Page>
      <PageHeader
        titleRef={title}
        title={
          active && active !== 'basics'
            ? t(`configurations.sections.${active}.title`)
            : t('configurations.title')
        }
        actions={
          canNavigate && (
            <search className="relative w-36 max-w-full sm:w-64">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label={t('configurations.search')}
                placeholder={t('configurations.searchPlaceholder')}
                className="ps-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </search>
          )
        }
      />
      <div
        className={cn(
          'grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:gap-8',
          canNavigate && 'xl:grid-cols-[13rem_minmax(0,1fr)]',
        )}
      >
        {canNavigate && active && (
          <SettingsNavigation areas={areas} active={active} onLink={clearSearch} />
        )}
        {searching && <SettingSearch areas={areas} search={search} onChoose={clearSearch} />}
        <div hidden={searching} className="min-w-0">
          {isAdmin && (openedEssentials || active === 'basics') && (
            <div hidden={active !== 'basics'}>
              <QuickSettings />
            </div>
          )}
          {tools.includes('modules') && (openedModules || active === 'modules') && (
            <section
              aria-label={t('configurations.sections.modules.title')}
              hidden={active !== 'modules'}
            >
              <AdminTab tab="modules" />
            </section>
          )}
          {active && active !== 'basics' && active !== 'modules' && (
            <TabBody key={active} tab={active} />
          )}
        </div>
      </div>
    </Page>
  );
}

function SettingSearch({
  areas,
  search,
  onChoose,
}: {
  areas: readonly SettingsArea[];
  search: string;
  onChoose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const words = search.trim().toLocaleLowerCase(i18n.language).split(/\s+/);
  const matches = areas.flatMap(({ key, tools }) =>
    tools.flatMap((section) => {
      const title = t(`configurations.sections.${section}.title`);
      const description = t(`configurations.sections.${section}.text`);
      const text =
        `${title} ${description} ${t(`configurations.groups.${key}.title`)}`.toLocaleLowerCase(
          i18n.language,
        );
      return words.every((word) => text.includes(word)) ? [{ section, title, description }] : [];
    }),
  );

  if (!matches.length) return <EmptyState>{t('configurations.noMatches')}</EmptyState>;
  return (
    <ul aria-label={t('configurations.searchResults')}>
      {matches.map(({ section, title, description }) => (
        <li key={section} className="py-2">
          <Link
            to={settingsPath(section)}
            className="flex min-h-11 items-center gap-2 font-semibold text-esn-cyan-text underline-offset-4 hover:underline"
            onClick={onChoose}
          >
            {title}
          </Link>
          <p className="text-sm text-muted-foreground">{description}</p>
        </li>
      ))}
    </ul>
  );
}

function TabBody({ tab }: { tab: SectionKey }) {
  switch (tab) {
    case 'emails':
      return <EmailTemplatesTab />;
    case 'categories':
      return <CategoriesTab />;
    case 'events':
      return <EventsTab />;
    case 'organisations':
      return <OrganisationsTab />;
    case 'regions':
      return <RegionsTab />;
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
  const { data: config, error } = useAdminConfig();
  if (!config) return <NotLoaded error={error} />;
  const Form = FORMS[tab];
  return <Form config={config} />;
}

const FORMS = {
  general: GeneralBrandingTab,
  modules: ModulesFeaturesTab,
  assembly: AssemblyRulesTab,
  access: RolesAccessTab,
  privacy: PrivacyTab,
};
