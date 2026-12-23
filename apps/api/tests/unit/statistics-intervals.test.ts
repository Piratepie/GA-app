import { describe, expect, it } from 'vitest';
import { listIntervals } from '../../src/features/statistics/service.js';

const list = (since: string, to: string, granularity: 'HOURLY' | 'DAILY' | 'MONTHLY') =>
  listIntervals(new Date(since), new Date(to), granularity);

describe('listIntervals', () => {
  it('includes the interval of both ends', () => {
    expect(list('2026-12-31T22:59:59Z', '2027-01-01T00:00:00Z', 'HOURLY')).toEqual([
      '2026-12-31T22',
      '2026-12-31T23',
      '2027-01-01T00',
    ]);
    expect(list('2028-02-28T23:00:00Z', '2028-03-01T01:00:00Z', 'DAILY')).toEqual([
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
    ]);
  });

  it('does not skip a short month when it starts on the 31st', () => {
    expect(list('2026-01-31T10:00:00Z', '2026-03-01T00:00:00Z', 'MONTHLY')).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
    ]);
  });

  it('refuses a period with too many intervals', () => {
    expect(() => list('2020-01-01T00:00:00Z', '2030-01-01T00:00:00Z', 'HOURLY')).toThrow(
      'Choose a shorter period',
    );
  });
});
