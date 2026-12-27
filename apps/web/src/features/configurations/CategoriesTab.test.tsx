import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { CategoriesTab } from './tabs/CategoriesTab';

// jsdom does not scroll.
Element.prototype.scrollIntoView = () => {};

describe('CategoriesTab', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 409 CATEGORY_IN_USE conflict inside an alert role on delete failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/categories') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            categories: [
              {
                id: 'cat-1',
                name: 'Governance',
                color: 'ESNcyan',
                archivedAt: null,
                createdAt: '2026-01-01T00:00:00Z',
                updatedAt: '2026-01-01T00:00:00Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/categories/cat-1') && init?.method === 'DELETE') {
        return new Response(
          JSON.stringify({
            error: { code: 'CATEGORY_IN_USE', message: 'In use by topic' },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <CategoriesTab />
        </ToastProvider>
      </QueryClientProvider>,
    );

    await user.click(await screen.findByRole('button', { name: 'More actions: Governance' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    const confirmButtons = screen.getAllByRole('button', { name: /^Delete$/i });
    const confirmDelete = confirmButtons[confirmButtons.length - 1];
    if (!confirmDelete) throw new Error('Expected confirm delete button');
    await user.click(confirmDelete);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/currently used by one or more topics/i);
  });
});
