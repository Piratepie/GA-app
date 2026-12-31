import { DEFAULT_GA_RULES, DEFAULT_MAJORITIES, type PublicConfiguration } from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/lib/AuthContext';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { LoginPage } from './LoginPage';

function makePublicConfig(overrides: Partial<PublicConfiguration> = {}): PublicConfiguration {
  return {
    appTitle: 'ESN Test GA',
    appSubtitle: 'Spring Assembly',
    supportEmail: 'help@esn.org',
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
    authProviders: { cas: true, oauth: false, dev: false },
    ...overrides,
  };
}

function renderLogin(initialEntry: string, config: PublicConfiguration) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.includes('/configurations/public')) {
      return new Response(JSON.stringify(config), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/auth/session')) {
      return new Response(JSON.stringify({ user: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/auth/dev/users')) {
      return new Response(
        JSON.stringify({
          users: [
            {
              id: 'admin',
              email: 'admin@esn.org',
              firstName: 'Ada',
              lastName: 'Admin',
              country: 'Belgium',
              section: 'ESN International',
              isAdmin: true,
              isDashboardManager: false,
              isOpportunitiesManager: false,
              isBanned: false,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 404 });
  });

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <PublicConfigProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialEntry]}>
              <LoginPage />
            </MemoryRouter>
          </AuthProvider>
        </PublicConfigProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CAS login CTA and hides Dev Login when authProviders.dev is false', async () => {
    renderLogin(
      '/auth',
      makePublicConfig({ authProviders: { cas: true, oauth: false, dev: false } }),
    );

    expect(
      await screen.findByRole('link', { name: /Sign in with ESN Accounts/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Development Login/i)).not.toBeInTheDocument();
  });

  it('offers the OAuth login first, and the older one below it, when it is switched on', async () => {
    renderLogin(
      '/auth?returnTo=/profile',
      makePublicConfig({ authProviders: { cas: true, oauth: true, dev: false } }),
    );

    expect(await screen.findByRole('link', { name: 'Use the older sign-in' })).toHaveAttribute(
      'href',
      '/api/v1/auth/cas/login?returnTo=%2Fprofile',
    );
    expect(screen.getByRole('link', { name: 'Sign in with ESN Accounts' })).toHaveAttribute(
      'href',
      '/api/v1/auth/oauth/login?returnTo=%2Fprofile',
    );
  });

  it.each([
    'OAUTH_FAILED',
    'OAUTH_UNAVAILABLE',
    'OAUTH_EMAIL_UNVERIFIED',
    'OAUTH_ACCOUNT_CONFLICT',
    'OAUTH_ORIGIN_UNKNOWN',
  ])('explains %s instead of showing the general message', async (code) => {
    renderLogin(`/auth?error=${code}`, makePublicConfig());
    expect(await screen.findByRole('alert')).not.toHaveTextContent(/could not complete your/i);
  });

  it('only shows test accounts after opening the Development Login dialog', async () => {
    renderLogin(
      '/auth',
      makePublicConfig({ authProviders: { cas: true, oauth: false, dev: true } }),
    );

    const trigger = await screen.findByRole('button', { name: 'Development Login' });
    expect(screen.queryByRole('button', { name: /Ada Admin/i })).not.toBeInTheDocument();
    await userEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Development Login' });
    expect(await within(dialog).findByRole('button', { name: /Ada Admin/i })).toBeVisible();
  });

  it('displays LOGIN_RESTRICTED alert with support email mailto link', async () => {
    renderLogin('/auth?error=LOGIN_RESTRICTED', makePublicConfig());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Access Restricted/i);
    expect(screen.getByRole('link', { name: /help@esn\.org/i })).toHaveAttribute(
      'href',
      'mailto:help@esn.org',
    );
  });

  it('sanitizes returnTo query parameter for C1 controls, NBSP, Unicode paths/queries, protocol-relative, backslash, and CRLF', async () => {
    const badCases = [
      '/foo\u0085bar',
      '/foo\u009bbar',
      '//evil.com/path',
      '/\\evil.com/path',
      '/foo\r\nSet-Cookie: pwn=1',
    ];

    for (const bad of badCases) {
      const { unmount } = renderLogin(
        `/auth?returnTo=${encodeURIComponent(bad)}`,
        makePublicConfig(),
      );
      const casLink = await screen.findByRole('link', { name: /Sign in with ESN Accounts/i });
      expect(casLink).toHaveAttribute('href', '/api/v1/auth/cas/login?returnTo=%2Fdashboard');
      unmount();
    }

    const nbspRender = renderLogin(
      `/auth?returnTo=${encodeURIComponent('/foo/\u00a0bar?q=\u00a01')}`,
      makePublicConfig(),
    );
    const nbspLink = await screen.findByRole('link', { name: /Sign in with ESN Accounts/i });
    expect(nbspLink).toHaveAttribute(
      'href',
      `/api/v1/auth/cas/login?returnTo=${encodeURIComponent('/foo/%C2%A0bar?q=%C2%A01')}`,
    );
    nbspRender.unmount();

    renderLogin(`/auth?returnTo=${encodeURIComponent('/Ελλάδα/topics?q=αβγ')}`, makePublicConfig());
    const unicodeLink = await screen.findByRole('link', { name: /Sign in with ESN Accounts/i });
    expect(unicodeLink).toHaveAttribute(
      'href',
      `/api/v1/auth/cas/login?returnTo=${encodeURIComponent('/%CE%95%CE%BB%CE%BB%CE%AC%CE%B4%CE%B1/topics?q=%CE%B1%CE%B2%CE%B3')}`,
    );
  });
});
