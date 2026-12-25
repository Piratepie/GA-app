import type { Permission } from '@ga-app/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type Ref, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigationType, useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { ActivityLogPanel } from '@/features/activity';
import { RehearsalSettings } from '@/features/rehearsal';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAdminConfig } from './api';
import { SECTION_GROUPS, type SectionGroup, type SectionKey } from './sections';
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

/** Administrators see everything; others only the parts their roles are for. */
export function ConfigurationsPage() {
  const { t } = useTranslation();
  const { isAdmin, can } = useAuth();
  const { config } = usePublicConfig();
  const { section } = useParams();
  const [searchParams] = useSearchParams();

  const isVisible = (key: SectionKey, permission?: Permission) => {
    if (key === 'rehearsal' && IS_REHEARSAL) return false;
    if (key === 'badges' && config.hideBadges) return false;
    return permission ? can(permission) : isAdmin;
  };
  const groups: VisibleGroup[] = SECTION_GROUPS.map((group) => ({
    key: group.key,
    sections: group.sections
      .filter((entry) => isVisible(entry.key, 'permission' in entry ? entry.permission : undefined))
      .map((entry) => entry.key),
  })).filter((group) => group.sections.length > 0);

  const sections = groups.flatMap((group) => group.sections);
  const wanted = searchParams.get('tab') ?? section;
  const hasOverview = sections.length > 1;
  const active = sections.find((key) => key === wanted) ?? (hasOverview ? undefined : sections[0]);

  // Only the part after the "?" changes, so the browser would stay halfway down the page.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(active);
  const navigationType = useNavigationType();
  useEffect(() => {
    if (shown.current === active) return;
    shown.current = active;
    title.current?.focus({ preventScroll: true });
    // With the back button, the browser goes to where somebody was.
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [active, navigationType]);

  if (!active) return <Overview groups={groups} title={title} />;
  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      {hasOverview && <SideMenu groups={groups} active={active} />}
      <div className={cn('min-w-0 space-y-6', !hasOverview && 'lg:col-span-2')}>
        <div>
          {hasOverview && (
            <Link
              to="/configurations"
              className="-mt-2 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-esn-cyan-text hover:underline lg:hidden"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              {t('configurations.all')}
            </Link>
          )}
          <h1
            ref={title}
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-foreground outline-none"
          >
            {t(`configurations.sections.${active}.title`)}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t(`configurations.sections.${active}.text`)}
          </p>
        </div>
        <TabBody tab={active} />
      </div>
    </div>
  );
}

interface VisibleGroup {
  key: SectionGroup['key'];
  sections: SectionKey[];
}

/** Everything there is to set, on one page, each with a line that says what it is for. */
function Overview({ groups, title }: { groups: VisibleGroup[]; title: Ref<HTMLHeadingElement> }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-8">
      <div>
        <h1
          ref={title}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-foreground outline-none"
        >
          {t('configurations.title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('configurations.subtitle')}</p>
      </div>
      {groups.map((group) => (
        <section
          key={group.key}
          aria-labelledby={`settings-${group.key}`}
          className="grid gap-3 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10"
        >
          <div className="lg:pt-3">
            <h2 id={`settings-${group.key}`} className="text-lg font-semibold tracking-tight">
              {t(`configurations.groups.${group.key}.title`)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t(`configurations.groups.${group.key}.text`)}
            </p>
          </div>
          <ul className="divide-y divide-border self-start overflow-hidden rounded-xl border border-border bg-background">
            {group.sections.map((key) => (
              <li
                key={key}
                className="relative flex items-center gap-3 px-4 py-3 transition-colors focus-within:bg-surface hover:bg-surface"
              >
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-baseline sm:gap-4">
                  <h3 className="font-semibold">
                    <Link
                      to={sectionPath(key)}
                      aria-describedby={`settings-${key}-text`}
                      className="after:absolute after:inset-0"
                    >
                      {t(`configurations.sections.${key}.title`)}
                    </Link>
                  </h3>
                  <p id={`settings-${key}-text`} className="text-sm text-muted-foreground">
                    {t(`configurations.sections.${key}.text`)}
                  </p>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The same list beside an open section, on a laptop. A phone has the link back instead. */
function SideMenu({ groups, active }: { groups: VisibleGroup[]; active: SectionKey }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('configurations.title')} className="hidden space-y-4 lg:block">
      <Link
        to="/configurations"
        className="flex min-h-8 items-center gap-1 text-sm font-medium text-esn-cyan-text hover:underline"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {t('configurations.all')}
      </Link>
      {groups.map((group) => (
        <div key={group.key}>
          <p id={`menu-${group.key}`} className="pb-1 pl-3 text-sm text-muted-foreground">
            {t(`configurations.groups.${group.key}.title`)}
          </p>
          <ul aria-labelledby={`menu-${group.key}`} className="border-l border-border">
            {group.sections.map((key) => (
              <li key={key}>
                <Link
                  to={sectionPath(key)}
                  aria-current={key === active ? 'page' : undefined}
                  className="-ml-px flex min-h-8 items-center border-l-2 border-transparent py-1 pl-3 text-sm font-medium hover:bg-surface aria-[current]:border-primary aria-[current]:font-semibold aria-[current]:text-primary"
                >
                  {t(`configurations.sections.${key}.title`)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

const sectionPath = (key: SectionKey) => `/configurations?tab=${key}`;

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
