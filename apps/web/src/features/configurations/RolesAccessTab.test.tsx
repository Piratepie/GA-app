import {
  type AdminConfiguration,
  DEFAULT_GA_RULES,
  DEFAULT_VOTING_RULES,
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
    votingRules: { ...DEFAULT_VOTING_RULES },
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

describe('RolesAccessTab role mapping editor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows interactively typing commas to add multiple patterns and submits parsed array cleanly', async () => {
    const user = userEvent.setup();
    const submittedPayloads: Array<Record<string, unknown>> = [];
    const baseConfig = makeAdminConfig();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/configurations/users')) {
        return new Response(JSON.stringify({ users: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/configurations') && init?.method === 'PATCH') {
        const parsed = JSON.parse(String(init.body)) as Record<string, unknown>;
        submittedPayloads.push(parsed);
        return new Response(
          JSON.stringify({
            ...baseConfig,
            roleMapping: parsed.roleMapping,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <RolesAccessTab config={baseConfig} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    const nationalBoardInput = screen.getByLabelText('National Boards') as HTMLInputElement;
    expect(nationalBoardInput.value).toBe(ESN_DEFAULT_ROLE_MAP.NATIONAL_BOARD.join(', '));

    // Type a comma + second pattern interactively — comma must NOT disappear!
    await user.type(nationalBoardInput, ', national.president');
    expect(nationalBoardInput.value).toBe(
      [...ESN_DEFAULT_ROLE_MAP.NATIONAL_BOARD, 'national.president'].join(', '),
    );

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(submittedPayloads).toHaveLength(1);
    });
    const roleMapping = submittedPayloads[0]?.roleMapping as Record<string, string[]>;
    expect(roleMapping).toEqual({
      NATIONAL_BOARD: [...ESN_DEFAULT_ROLE_MAP.NATIONAL_BOARD, 'national.president'],
    });
  });

  it('allows clearing a role mapping field, blocks empty submit with inline alert, and resets via Reset to ESN defaults', async () => {
    const user = userEvent.setup();
    const baseConfig = makeAdminConfig();
    const saveSpy = vi.fn();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/configurations/users')) {
        return new Response(JSON.stringify({ users: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/configurations') && init?.method === 'PATCH') {
        saveSpy();
        return new Response(JSON.stringify(baseConfig), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <RolesAccessTab config={baseConfig} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    const nationalBoardInput = screen.getByLabelText('National Boards') as HTMLInputElement;
    await user.clear(nationalBoardInput);
    expect(nationalBoardInput.value).toBe('');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/National Boards/);
    expect(saveSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Reset to ESN defaults/i }));
    expect(nationalBoardInput.value).toBe(ESN_DEFAULT_ROLE_MAP.NATIONAL_BOARD.join(', '));
  });
});
