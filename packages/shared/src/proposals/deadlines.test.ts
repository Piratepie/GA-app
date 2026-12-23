import { describe, expect, it } from 'vitest';
import { DEFAULT_GA_RULES, parseGaRules } from '../schemas/ga-rules.js';
import { dayIn, daysBefore, deadlineTypeOf, proposalDeadlines } from './deadlines.js';

describe('proposal deadlines', () => {
  it('counts calendar days back, over summer time and leap days', () => {
    expect(daysBefore('2027-05-15', 61)).toBe('2027-03-15');
    expect(daysBefore('2028-03-01', 1)).toBe('2028-02-29');
  });

  it('uses the day of the time zone', () => {
    const now = new Date('2027-04-14T22:30:00Z');
    expect(dayIn('Europe/Brussels', now)).toBe('2027-04-15');
    expect(dayIn('UTC', now)).toBe('2027-04-14');
  });

  it('includes the last day itself', () => {
    const openOn = (today: string) =>
      proposalDeadlines('2027-05-15', DEFAULT_GA_RULES, today)
        .filter((deadline) => deadline.isOpen)
        .map((deadline) => deadline.type);
    expect(openOn('2027-03-15')).toEqual(['BOARD', 'GENERAL', 'AMENDMENT']);
    expect(openOn('2027-03-16')).toEqual(['GENERAL', 'AMENDMENT']);
    expect(openOn('2027-04-14')).toEqual(['GENERAL', 'AMENDMENT']);
    expect(openOn('2027-04-15')).toEqual(['AMENDMENT']);
    expect(openOn('2027-04-29')).toEqual(['AMENDMENT']);
    expect(openOn('2027-04-30')).toEqual([]);
  });

  it('gives the board its own deadline only for the Statutes and Internal Rules', () => {
    const board = { proposer: 'BOARD', isAmendment: false } as const;
    expect(deadlineTypeOf({ ...board, kind: 'STATUTES' })).toBe('BOARD');
    expect(deadlineTypeOf({ ...board, kind: 'OTHER' })).toBe('GENERAL');
    expect(deadlineTypeOf({ ...board, kind: 'STATUTES', isAmendment: true })).toBe('AMENDMENT');
  });

  it('fills in rules that did not exist yet when the settings were saved', () => {
    expect(parseGaRules({ submitDays: 45 })).toEqual({ ...DEFAULT_GA_RULES, submitDays: 45 });
    expect(parseGaRules('broken')).toEqual(DEFAULT_GA_RULES);
  });
});
