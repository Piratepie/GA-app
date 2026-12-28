import { DEFAULT_GA_RULES } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { nextPublication } from '../../src/features/agenda/publications.js';

const FIRST_DAY = '2027-05-14';

describe('nextPublication', () => {
  it('asks for the provisional agenda first, and then for the final one', () => {
    const today = '2027-01-01';
    expect(nextPublication(null, FIRST_DAY, DEFAULT_GA_RULES, today)).toEqual({
      stage: 'PROVISIONAL',
      deadline: { day: '2027-04-14', status: 'FAR' },
    });
    expect(nextPublication('PROVISIONAL', FIRST_DAY, DEFAULT_GA_RULES, today)).toEqual({
      stage: 'FINAL',
      deadline: { day: '2027-05-07', status: 'FAR' },
    });
    expect(nextPublication('FINAL', FIRST_DAY, DEFAULT_GA_RULES, today)).toBeNull();
  });

  it('warns a week ahead, and the last day itself is still in time', () => {
    const status = (today: string) =>
      nextPublication(null, FIRST_DAY, DEFAULT_GA_RULES, today)?.deadline?.status;
    expect(status('2027-04-06')).toBe('FAR');
    expect(status('2027-04-07')).toBe('NEAR');
    expect(status('2027-04-14')).toBe('NEAR');
    expect(status('2027-04-15')).toBe('PAST');
  });

  it('leaves out the provisional agenda for an organisation that has none', () => {
    const rules = { ...DEFAULT_GA_RULES, agendaProvisionalDays: null };
    expect(nextPublication(null, FIRST_DAY, rules, '2027-01-01')?.stage).toBe('FINAL');
  });

  it('knows no deadline without a first day', () => {
    expect(nextPublication(null, null, DEFAULT_GA_RULES, '2027-01-01')).toEqual({
      stage: 'PROVISIONAL',
      deadline: null,
    });
  });
});
