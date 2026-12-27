import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useServerClock } from './useServerClock';

it('counts the time since the answer arrived, also when the clock appears later', () => {
  const answer = '2026-12-27T20:00:00.000Z';
  const { result } = renderHook(() => useServerClock(answer, Date.now() - 50_000));
  const passed = result.current - Date.parse(answer);
  expect(passed).toBeGreaterThanOrEqual(50_000);
  expect(passed).toBeLessThan(55_000);
});
