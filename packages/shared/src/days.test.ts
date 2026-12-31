import { describe, expect, it } from 'vitest';
import { dayIn, daysBefore } from './days.js';

describe('days', () => {
  it('counts calendar days back, over summer time and leap days', () => {
    expect(daysBefore('2027-05-15', 61)).toBe('2027-03-15');
    expect(daysBefore('2028-03-01', 1)).toBe('2028-02-29');
  });

  it('uses the day of the time zone', () => {
    const now = new Date('2027-04-14T22:30:00Z');
    expect(dayIn('Europe/Brussels', now)).toBe('2027-04-15');
    expect(dayIn('UTC', now)).toBe('2027-04-14');
  });
});
