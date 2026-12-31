import { ACTIVITY_ACTIONS, ACTIVITY_AREAS } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { fieldName, isTimestamp } from './domain/format';

describe('activity log texts', () => {
  it('has a text for every action and every area', () => {
    const keys = [
      ...ACTIVITY_ACTIONS.map((action) => `activity.actions.${action}`),
      ...ACTIVITY_AREAS.map((area) => `activity.areas.${area}`),
    ];
    expect(keys.filter((key) => !i18n.exists(key, { count: 2 }))).toEqual([]);
  });

  it('makes names of fields readable', () => {
    expect(fieldName('activityLogMonths')).toBe('Activity log months');
    expect(fieldName('gaRules.maxProxies')).toBe('Ga rules: max proxies');
    expect(fieldName('Approve the budget?: Approve')).toBe('Approve the budget?: Approve');
  });

  it('recognises a moment, but not a text that starts with a date', () => {
    expect(isTimestamp('2027-05-01T10:00:00.000Z')).toBe(true);
    expect(isTimestamp('2027-05-01 is the day')).toBe(false);
  });
});
