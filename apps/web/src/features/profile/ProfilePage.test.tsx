import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/lib/AuthContext';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { ProfilePage } from './ProfilePage';

function renderProfile(roles: string[], appRoles: string[]) {
  const user = {
    id: 'somebody',
    email: 'somebody@example.org',
    firstName: 'Some',
    lastName: 'Body',
    roles,
    appRoles,
    section: 'ESN Amsterdam',
    country: 'ESN the Netherlands',
    permissions: [],
  };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const isSession = String(input).includes('/auth/session');
    return new Response(JSON.stringify(isSession ? { user } : {}), {
      status: isSession ? 200 : 404,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PublicConfigProvider>
        <AuthProvider>
          <ToastProvider>
            <MemoryRouter>
              <ProfilePage />
            </MemoryRouter>
          </ToastProvider>
        </AuthProvider>
      </PublicConfigProvider>
    </QueryClientProvider>,
  );
}

describe('The roles on the profile', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows teams and the names in ESN Accounts, without "Anybody on ... level"', async () => {
    renderProfile(
      ['Local.alumnus', 'International.agmchair'],
      ['INTERNATIONAL_GA_CT', 'INTERNATIONAL_LEVEL', 'LOCAL_LEVEL'],
    );
    expect(await screen.findByText('GA Chairing Team')).toBeInTheDocument();
    expect(
      screen.getByText('In ESN Accounts: Local.alumnus, International.agmchair'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Anybody on/)).toBeNull();
  });

  it('says so when ESN Accounts gives no role', async () => {
    renderProfile([], []);
    expect(await screen.findByText('ESN Accounts gives you no role.')).toBeInTheDocument();
  });
});
