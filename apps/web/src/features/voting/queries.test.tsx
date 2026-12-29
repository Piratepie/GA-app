import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRollCallQr, useVotingSession } from './queries';

const DAY_MS = 24 * 60 * 60_000;

describe('useVotingSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['that somebody will open by hand', null],
    ['that is planned 40 days ahead', 40 * DAY_MS],
  ])('asks every 15 seconds about a vote %s', async (_, opensIn) => {
    const startsAt = opensIn === null ? null : new Date(Date.now() + opensIn).toISOString();
    const session = { id: 'vote-1', status: 'READY', plannedOpening: startsAt && { startsAt } };
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(session));
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { unmount } = renderHook(() => useVotingSession('vote-1'), { wrapper });
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(fetch).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(fetch).toHaveBeenCalledTimes(3);
    unmount();
  });
});

describe('useRollCallQr', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks for the next code on time when the clock of the laptop is wrong', async () => {
    vi.useFakeTimers({ now: new Date('2027-05-01T09:00:00Z') });
    const qr = { now: '2027-05-01T10:00:04.000Z', expiresAt: '2027-05-01T10:00:10.000Z' };
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(qr));
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { unmount } = renderHook(() => useRollCallQr('roll-call-1'), { wrapper });
    await act(() => vi.advanceTimersByTimeAsync(5_900));
    expect(fetch).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(fetch).toHaveBeenCalledTimes(2);
    unmount();
  });
});
