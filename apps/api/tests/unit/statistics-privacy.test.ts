import { SMALL_GROUPS } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { hoursBefore } from '../../src/features/statistics/overview-service.js';
import { groupsToHide, mergeSmallGroups } from '../../src/features/statistics/privacy.js';

const hide = (groups: Record<string, number>, minimum: number) =>
  [
    ...groupsToHide(
      Object.entries(groups).map(([name, people]) => ({ name, people })),
      minimum,
    ),
  ].sort();

describe('small groups in the statistics', () => {
  it('hides nothing when every group is large enough', () => {
    expect(hide({ Italy: 3, Malta: 5 }, 3)).toEqual([]);
    expect(hide({ Italy: 0, Malta: 5 }, 1)).toEqual([]);
  });

  it('hides small groups', () => {
    expect(hide({ Italy: 2, Malta: 1, Spain: 9 }, 3)).toEqual(['Italy', 'Malta']);
  });

  it('hides one more when a single small group would follow from the total', () => {
    expect(hide({ Italy: 4, Malta: 1, Spain: 9 }, 3)).toEqual(['Italy', 'Malta']);
    expect(hide({ Malta: 1 }, 3)).toEqual(['Malta']);
  });

  it('puts small groups together without their names, and keeps the sum', () => {
    const row = (name: string, users: number, interval = '') => ({ name, users, interval });
    const merged = mergeSmallGroups(
      [row('Italy', 4), row('Malta', 1), row('Spain', 2)],
      [row('Italy', 1, 'a'), row('Malta', 1, 'a'), row('Spain', 2, 'b')],
      3,
    );
    expect(merged.totals).toEqual({ Italy: 4, [SMALL_GROUPS]: 3 });
    // Spain goes too, because Malta alone would be the only one behind "small groups"
    const single = mergeSmallGroups(
      [row('Italy', 12), row('Spain', 4), row('Malta', 1)],
      [row('Spain', 4, 'a'), row('Malta', 1, 'a')],
      3,
    );
    expect(single.totals).toEqual({ Italy: 12, [SMALL_GROUPS]: 5 });
    expect(new Set(single.series.map(({ name }) => name))).toEqual(new Set([SMALL_GROUPS]));
    // Italy has enough people over the whole period, so a quiet interval is fine.
    expect(merged.series.map(({ name }) => name)).toEqual(['Italy', SMALL_GROUPS, SMALL_GROUPS]);
  });
});

describe('hoursBefore', () => {
  it('has the same number of hours and does not overlap', () => {
    expect(hoursBefore(new Date('2027-05-02T00:00:00Z'), new Date('2027-05-02T23:59:59Z'))).toEqual(
      { firstHour: '2027-05-01T00', lastHour: '2027-05-01T23' },
    );
    expect(hoursBefore(new Date('2027-05-02T10:30:00Z'), new Date('2027-05-02T10:45:00Z'))).toEqual(
      { firstHour: '2027-05-02T09', lastHour: '2027-05-02T09' },
    );
  });
});
