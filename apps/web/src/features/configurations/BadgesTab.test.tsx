import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { BadgesTab } from './tabs/BadgesTab';

afterEach(() => vi.restoreAllMocks());

const badge = { id: 'HELPER', name: 'Helper', imageUrl: '/helper.svg', isBuiltIn: false };
const member = { id: 'vera', name: 'Vera Voter', section: 'ESN Utrecht', country: 'Netherlands' };

it('gives a badge without loading the page again', async () => {
  const user = userEvent.setup();
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (init?.method === 'POST') return Response.json({ badgeId: badge.id });
    if (url.includes('/vera')) return Response.json({ badges: [] });
    return Response.json(url.includes('/users') ? { users: [member] } : { badges: [badge] });
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <BadgesTab />
      </ToastProvider>
    </QueryClientProvider>,
  );
  await user.type(await screen.findByRole('searchbox'), 'Vera');
  await user.click(await screen.findByRole('button', { name: /Vera Voter/ }));
  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: 'Helper' }));

  const form = screen.getByRole('button', { name: 'Award' }).closest('form');
  if (!form) throw new Error('The button is not in a form');
  // False when the page stops the browser from sending the form itself.
  expect(fireEvent.submit(form)).toBe(false);
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/vera.*HELPER/),
      expect.objectContaining({ method: 'POST' }),
    ),
  );
});
