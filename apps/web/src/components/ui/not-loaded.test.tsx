import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth } from '@/components/layout/RouteGuards';
import { ToastProvider } from '@/components/ui/toast';
import { OpportunityPage } from '@/features/opportunities/OpportunityPage';
import { AuthProvider } from '@/lib/AuthContext';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { createAppQueryClient } from '@/lib/queryClient';

vi.mock('@/components/ui/rich-text', () => ({ RichText: () => null }));

const ANSWERS: Record<string, unknown> = {
  '/configurations/public': { appTitle: 'Assembly app', timezone: 'Europe/Brussels' },
  '/auth/session': { user: { id: 'voter_nl', permissions: [], isBanned: false } },
  '/opportunities/1': {
    id: '1',
    name: 'Open call',
    description: '',
    isClosed: false,
    isDraft: false,
    attachments: [],
    reviewers: [],
    expectedAttachments: [],
  },
  '/opportunities/1/applications': { applications: [] },
};

/** `isDown` is the error page of the web server while the app restarts. */
function open(isDown = () => false, status = 502) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    if (isDown()) return new Response('No page', { status });
    const answer = ANSWERS[String(input).replace('/api/v1', '')] ?? { items: [] };
    return new Response(JSON.stringify(answer), {
      headers: { 'Content-Type': 'application/json' },
    });
  });
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const page = (
    <RequireAuth>
      <OpportunityPage />
    </RequireAuth>
  );
  const router = createMemoryRouter(
    [
      { path: '/auth', element: <h1>Sign in</h1> },
      { path: '/opportunities/:id', element: page },
    ],
    { initialEntries: ['/opportunities/1'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <PublicConfigProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </PublicConfigProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

// jsdom has no layout, so it cannot scroll
Element.prototype.scrollIntoView = () => {};

describe('NotLoaded', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it('keeps what somebody typed when fetching the page again fails', async () => {
    let isDown = false;
    const queryClient = open(() => isDown);
    const [apply] = await screen.findAllByRole('button', { name: 'Apply' });
    await userEvent.click(apply as HTMLElement);
    const motivation = await screen.findByLabelText(/motivation/i);
    await userEvent.type(motivation, 'Half an hour of work');

    isDown = true;
    await act(() => queryClient.refetchQueries());
    await waitFor(() =>
      expect(
        queryClient
          .getQueryCache()
          .getAll()
          .every((query) => query.state.error),
      ).toBe(true),
    );
    expect(motivation).toBeInTheDocument();
    expect(motivation).toHaveValue('Half an hour of work');
  });

  it('says that the server cannot be reached, instead of asking to sign in again', async () => {
    let isDown = true;
    open(() => isDown);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull();
    isDown = false;
    await userEvent.click(retry);
    await screen.findByRole('heading', { name: 'Open call' });
  });

  it('asks to sign in when the server says that somebody is not signed in', async () => {
    open(() => true, 401);
    await screen.findByRole('heading', { name: 'Sign in' });
  });

  it('shows that something was deleted while it was open', async () => {
    let isGone = false;
    const queryClient = open(() => isGone, 404);
    await screen.findByRole('heading', { name: 'Open call' });
    isGone = true;
    await act(() => queryClient.refetchQueries({ queryKey: ['opportunities'] }));
    await screen.findByRole('alert');
    expect(screen.queryByRole('heading', { name: 'Open call' })).toBeNull();
  });

  it('does not take somebody for signed out while the phone has no connection', async () => {
    open(() => true);
    await screen.findByRole('button', { name: 'Try again' });
    onlineManager.setOnline(false);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull();
  });

  it('is used by every page, because a page that looks at the error first loses what was typed', () => {
    const sources = import.meta.glob<string>('/src/{features,components}/**/*.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const errorFirst = Object.entries(sources)
      .filter(([file]) => !/(not-loaded|\.test)\.tsx$/.test(file))
      .filter(([, source]) => /if \(!?[\w.]*[eE]rror\) return/.test(source))
      .map(([file]) => file);
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    expect(errorFirst).toEqual([]);
  });
});
