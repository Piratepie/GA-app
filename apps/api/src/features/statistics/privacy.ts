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
 * Puts the small groups together under one name, so that nothing says which they are. The sums stay
 * right, because the chart adds up the groups of each interval.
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
  return {
    totals,
    series: series.map((row) => (small.has(row.name) ? { ...row, name: SMALL_GROUPS } : row)),
  };
}
