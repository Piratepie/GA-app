import {
  type AdminConfiguration,
  DEFAULT_GA_RULES,
  DEFAULT_MAJORITIES,
  ESN_DEFAULT_ROLE_MAP,
} from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { RolesAccessTab } from './tabs/RolesAccessTab';

function makeAdminConfig(): AdminConfiguration {
  return {
    appTitle: 'GA app',
    appSubtitle: '',
    supportEmail: 'support@esn.org',
    appLogoMediaId: null,
    appLogoUrl: null,
    appLogoDarkMediaId: null,
    appLogoDarkUrl: null,
    timezone: 'Europe/Brussels',
    usersOriginDisplay: 'section',
    hideQATopics: false,
    hideOpportunities: false,
    hideVoting: false,
    hideAgenda: false,
    hideProposals: false,
    hideBadges: false,
    hidePush: false,
    enabledLanguages: ['en'],
    defaultLanguage: 'en',
    votingEntityLabel: 'Section',
    equalVoteShare: DEFAULT_GA_RULES.equalVoteShare,
    majorities: DEFAULT_MAJORITIES,
    privacyPolicyUrl: '',
    legalEntityName: 'ESN',
    authProviders: { cas: true, oauth: false, dev: true },
    administrators: ['admin'],
    teamAdministrators: [],
    dashboardManagers: [],
    opportunitiesManagers: [],
    bannedUsers: [],
    allowedCountries: [],
    allowedSections: [],
    openLoginConfirmed: false,
    gaCtAreAdministrators: true,
    roleMapping: { ...ESN_DEFAULT_ROLE_MAP },
    gaRules: DEFAULT_GA_RULES,
    personalDataRetentionMonths: 12,
    voterAddressMonths: 3,
    personalDataDeletionFrom: null,
    statisticsSmallestGroup: 3,
    unusedAccountMonths: 36,
    activityLogMonths: 36,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('RolesAccessTab', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lets administrators revoke a legacy assignment without changing ESN role mapping', async () => {
    const user = userEvent.setup();
    const config = { ...makeAdminConfig(), dashboardManagers: ['former_manager'] };
    const saved: unknown[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/configurations/users')) return Response.json({ users: [] });
      if (url.endsWith('/configurations') && init?.method === 'PATCH') {
        saved.push(JSON.parse(String(init.body)));
        return Response.json({ ...config, dashboardManagers: [] });
      }
      return new Response('{}', { status: 404 });
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RolesAccessTab config={config} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('tab', { name: 'Exceptions' }));
    expect(screen.queryByRole('tab', { name: 'ESN roles' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add to Home page managers' }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Remove former_manager from Home page managers' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(saved).toEqual([{ dashboardManagers: { add: [], remove: ['former_manager'] } }]),
    );
  });
});
