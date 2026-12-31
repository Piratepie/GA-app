import { describe, expect, it } from 'vitest';
import { toRange } from './period';

const NOW = Date.parse('2027-05-10T12:00:00Z');
const custom = (from: string, until: string) => toRange({ period: 'custom', from, until }, NOW);

describe('toRange', () => {
  it('counts back from now', () => {
    expect(toRange({ period: 'week', from: '', until: '' }, NOW)).toEqual({
      since: '2027-05-04T12:00:00.000Z',
      to: '2027-05-10T12:00:00.000Z',
      granularity: 'DAILY',
    });
  });

  it('includes both chosen days, in steps that fit', () => {
    expect(custom('2027-05-01', '2027-05-04')).toEqual({
      since: '2027-05-01T00:00:00.000Z',
      to: '2027-05-04T23:59:59.999Z',
      granularity: 'DAILY',
    });
    expect(custom('2027-05-01', '2027-05-01')?.granularity).toBe('HOURLY');
    expect(custom('2026-05-01', '2027-05-01')?.granularity).toBe('MONTHLY');
  });

  it('waits for two complete dates in the right order', () => {
    expect(custom('2027-05-01', '')).toBeNull();
    expect(custom('2027-05-04', '2027-05-01')).toBeNull();
    expect(custom('nonsense', 'x')).toBeNull();
  });
});
