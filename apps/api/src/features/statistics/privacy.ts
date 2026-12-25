import { SMALL_GROUPS } from '@ga-app/shared';
import type { SeriesRow } from './repository.js';

/**
 * Names that must not get a number: every group with fewer than `minimum` people. When those
 * together are still fewer than that, the next smallest go too. Otherwise somebody could take
 * the visible groups from the total and find the number after all.
 */
export function groupsToHide(
  groups: ReadonlyArray<{ name: string; people: number }>,
  minimum: number,
): Set<string> {
  const hidden = new Set<string>();
  // With 1 every number is shown, zero included.
  if (minimum <= 1) return hidden;
  let hiddenPeople = 0;
  for (const { name, people } of [...groups].sort((a, b) => a.people - b.people)) {
    if (people >= minimum && (hidden.size === 0 || hiddenPeople >= minimum)) break;
    hidden.add(name);
    hiddenPeople += people;
  }
  return hidden;
}

/**
 * Puts the small groups together under one name, so that nothing says which they are.
 * Uses complementary suppression via `groupsToHide`, omits `SMALL_GROUPS` if its combined
 * total is still below `minimum`, and suppresses per-interval buckets below `minimum`.
 */
export function mergeSmallGroups(
  wholePeriod: readonly SeriesRow[],
  series: readonly SeriesRow[],
  minimum: number,
) {
  const small = groupsToHide(
    wholePeriod.map(({ name, users }) => ({ name, people: users })),
    minimum,
  );
  const totals: Record<string, number> = {};
  for (const { name, users } of wholePeriod) {
    const key = small.has(name) ? SMALL_GROUPS : name;
    totals[key] = (totals[key] ?? 0) + users;
  }
  const dropSmallGroups =
    minimum > 1 && SMALL_GROUPS in totals && (totals[SMALL_GROUPS] ?? 0) < minimum;
  if (dropSmallGroups) {
    delete totals[SMALL_GROUPS];
  }

  const aggregated = new Map<string, SeriesRow>();
  for (const row of series) {
    const name = small.has(row.name) ? SMALL_GROUPS : row.name;
    if (dropSmallGroups && name === SMALL_GROUPS) continue;
    const key = `${name}\0${row.interval}`;
    const existing = aggregated.get(key);
    if (existing) {
      existing.users += row.users;
    } else {
      aggregated.set(key, { interval: row.interval, name, users: row.users });
    }
  }

  return {
    totals,
    series: [...aggregated.values()].filter(({ users }) => minimum <= 1 || users >= minimum),
  };
}
