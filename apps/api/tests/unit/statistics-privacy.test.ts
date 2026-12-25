import { SMALL_GROUPS } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { countWithReaders, hoursBefore } from '../../src/features/statistics/overview-service.js';
import { groupsToHide, mergeSmallGroups } from '../../src/features/statistics/privacy.js';
import { toSeries } from '../../src/features/statistics/service.js';

const hide = (groups: Record<string, number>, minimum: number) =>
  [
    ...groupsToHide(
      Object.entries(groups).map(([name, people]) => ({ name, people })),
      minimum,
    ),
  ].sort();

const row = (name: string, users: number, interval = '') => ({ name, users, interval });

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

  it('puts small groups together without their names, and suppresses small per-interval buckets', () => {
    const merged = mergeSmallGroups(
      [row('Italy', 4), row('Malta', 1), row('Spain', 2)],
      [
        row('Italy', 3, 'a'),
        row('Italy', 1, 'b'),
        row('Malta', 1, 'a'),
        row('Spain', 2, 'a'),
        row('Spain', 2, 'b'),
      ],
      3,
    );
    expect(merged.totals).toEqual({ Italy: 4, [SMALL_GROUPS]: 3 });
    expect(merged.series).toEqual([
      { interval: 'a', name: 'Italy', users: 3 },
      { interval: 'a', name: SMALL_GROUPS, users: 3 },
    ]);
  });

  it('uses complementary suppression in mergeSmallGroups so a single small group is not isolated', () => {
    const merged = mergeSmallGroups(
      [row('Italy', 12), row('Spain', 4), row('Malta', 1)],
      [row('Italy', 6, 'a'), row('Spain', 4, 'a'), row('Malta', 1, 'a')],
      3,
    );
    expect(merged.totals).toEqual({ Italy: 12, [SMALL_GROUPS]: 5 });
    expect(merged.series).toEqual([
      { interval: 'a', name: 'Italy', users: 6 },
      { interval: 'a', name: SMALL_GROUPS, users: 5 },
    ]);
  });

  it('omits SMALL_GROUPS completely when its combined total is still below minimum', () => {
    const single = mergeSmallGroups([row('Malta', 1)], [row('Malta', 1, 'a')], 3);
    expect(single.totals).toEqual({});
    expect(single.series).toEqual([]);

    const pair = mergeSmallGroups(
      [row('Malta', 1), row('Spain', 1)],
      [row('Malta', 1, 'a'), row('Spain', 1, 'a')],
      3,
    );
    expect(pair.totals).toEqual({});
    expect(pair.series).toEqual([]);
  });

  it('preserves all groups and per-interval counts when minimum is 1', () => {
    const merged = mergeSmallGroups(
      [row('Italy', 4), row('Malta', 1)],
      [row('Italy', 1, 'a'), row('Malta', 1, 'a')],
      1,
    );
    expect(merged.totals).toEqual({ Italy: 4, Malta: 1 });
    expect(merged.series).toEqual([
      { interval: 'a', name: 'Italy', users: 1 },
      { interval: 'a', name: 'Malta', users: 1 },
    ]);
  });
});

describe('toSeries', () => {
  it('suppresses per-interval counts below minimum when minimum > 1', () => {
    const result = toSeries(
      [row('Italy', 1, 'h1'), row('Italy', 3, 'h2'), row('Spain', 2, 'h1')],
      ['h1', 'h2'],
      3,
    );
    expect(result).toEqual({ Italy: [0, 3] });
  });

  it('keeps all per-interval counts when minimum is 1', () => {
    const result = toSeries([row('Italy', 1, 'h1'), row('Malta', 1, 'h2')], ['h1', 'h2'], 1);
    expect(result).toEqual({ Italy: [1, 0], Malta: [0, 1] });
  });
});

describe('countWithReaders', () => {
  it('excludes suppressed groups and empty names', () => {
    expect(
      countWithReaders([
        { name: 'Italy', people: 12 },
        { name: 'Spain', people: null },
        { name: 'Malta', people: null },
        { name: 'Netherlands', people: 0 },
        { name: '', people: 5 },
      ]),
    ).toBe(1);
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
