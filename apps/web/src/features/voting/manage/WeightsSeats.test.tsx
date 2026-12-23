import type { VotingSessionDto } from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { WeightsSeats } from './WeightsSeats';

const seat = (code: string, weight: number) => ({
  id: code,
  voterIdentifier: code,
  label: `Testland ${code}`,
  weight,
});

function renderWith(tickets: ReturnType<typeof seat>[]) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    async () =>
      new Response(
        JSON.stringify({ published: { rows: [{ code: 'QA', name: 'Testland QA', weight: 3 }] } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  );
  const session = { id: 'vote', eventId: 'ga', isWeighted: true, tickets };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter>
          <WeightsSeats session={session as unknown as VotingSessionDto} />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('WeightsSeats', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('warns about a seat of an organisation that is not in the published weights', async () => {
    renderWith([seat('QA', 3), seat('QB', 5)]);
    const warning = await screen.findByRole('alert');
    expect(warning).toHaveTextContent('One seat is not in the published voting weights');
    expect(warning).toHaveTextContent('Testland QB');
    expect(warning).not.toHaveTextContent('Testland QA');
  });

  it('does not warn when every seat is in the published weights', async () => {
    renderWith([seat('QA', 3)]);
    expect(await screen.findByText(/match the published voting weights/)).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
