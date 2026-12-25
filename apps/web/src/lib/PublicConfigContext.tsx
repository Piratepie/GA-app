import type { PublicConfiguration } from '@ga-app/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect } from 'react';
import { apiUrl, IS_REHEARSAL } from '@/lib/basePath';
import { apiGet } from './api';

const DEFAULT_PUBLIC_CONFIG: PublicConfiguration = {
  appTitle: 'Assembly app',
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

export function PublicConfigProvider({ children }: { children: ReactNode }) {
  const query = useQuery<PublicConfiguration, Error>({
    queryKey: ['configurations', 'public'],
    queryFn: () => apiGet<PublicConfiguration>('/configurations/public'),
  });

  const config = query.data ?? DEFAULT_PUBLIC_CONFIG;

  useEffect(() => {
    const title = config.appTitle || 'ESN Assembly';
    document.title = IS_REHEARSAL ? `Rehearsal: ${title}` : title;
  }, [config.appTitle]);

  const getLogoUrl = (dark = false, thumb = true): string | null => {
    const mediaId = dark ? config.appLogoDarkMediaId : config.appLogoMediaId;
    if (!mediaId) return null;
    return apiUrl(`/media/images/${mediaId}${thumb ? '?thumb=true' : ''}`);
  };

  if (query.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div role="status" className="text-sm font-medium text-muted-foreground">
          Loading ESN Assembly...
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
