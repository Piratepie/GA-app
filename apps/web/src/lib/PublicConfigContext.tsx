import { DEFAULT_GA_RULES, DEFAULT_MAJORITIES, type PublicConfiguration } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { createContext, type ReactNode, useContext, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUrl, IS_REHEARSAL } from '@/lib/basePath';
import { apiGet } from './api';

const DEFAULT_PUBLIC_CONFIG: PublicConfiguration = {
  appTitle: 'GA app',
  appSubtitle: '',
  supportEmail: '',
  appLogoMediaId: null,
  appLogoUrl: null,
  appLogoDarkMediaId: null,
  appLogoDarkUrl: null,
  timezone: 'Europe/Brussels',
  usersOriginDisplay: 'country',
  hideQATopics: false,
  hideOpportunities: false,
  hideVoting: false,
  hideAgenda: false,
  hideProposals: false,
  hideBadges: false,
  hidePush: false,
  enabledLanguages: ['en'],
  defaultLanguage: 'en',
  votingEntityLabel: 'Country',
  equalVoteShare: DEFAULT_GA_RULES.equalVoteShare,
  majorities: DEFAULT_MAJORITIES,
  privacyPolicyUrl: '',
  legalEntityName: '',
  authProviders: {
    cas: true,
    oauth: false,
    dev: false,
  },
};

interface PublicConfigContextValue {
  config: PublicConfiguration;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
  getLogoUrl: (dark?: boolean, thumb?: boolean) => string | null;
}

const PublicConfigContext = createContext<PublicConfigContextValue | null>(null);

const appTitle = (config: PublicConfiguration, t: TFunction) => {
  const title = config.appTitle || DEFAULT_PUBLIC_CONFIG.appTitle;
  return IS_REHEARSAL ? t('rehearsal.tabTitle', { title }) : title;
};

export function PublicConfigProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const query = useQuery<PublicConfiguration, Error>({
    queryKey: ['configurations', 'public'],
    queryFn: () => apiGet<PublicConfiguration>('/configurations/public'),
  });

  const config = query.data ?? DEFAULT_PUBLIC_CONFIG;

  const getLogoUrl = (dark = false, thumb = true): string | null => {
    const mediaId = dark ? config.appLogoDarkMediaId : config.appLogoMediaId;
    if (!mediaId) return null;
    return apiUrl(`/media/images/${mediaId}${thumb ? '?thumb=true' : ''}`);
  };

  const title = appTitle(config, t);
  // Before the effects of the page, which puts its own name in front: see `usePageTitle`.
  useLayoutEffect(() => {
    document.title = title;
  }, [title]);

  if (query.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div role="status" className="text-sm font-medium text-muted-foreground">
          {t('common.loading')}
        </div>
      </div>
    );
  }

  return (
    <PublicConfigContext.Provider
      value={{
        config,
        isLoading: query.isLoading,
        error: query.error ?? null,
        refetch: () => query.refetch(),
        getLogoUrl,
      }}
    >
      {children}
    </PublicConfigContext.Provider>
  );
}

export function usePublicConfig(): PublicConfigContextValue {
  const ctx = useContext(PublicConfigContext);
  if (!ctx) {
    throw new Error('usePublicConfig must be used within PublicConfigProvider');
  }
  return ctx;
}

/** What the browser tab shows: the name of the app, and whether this is a rehearsal. */
export function useAppTitle() {
  const { t } = useTranslation();
  return appTitle(usePublicConfig().config, t);
}
