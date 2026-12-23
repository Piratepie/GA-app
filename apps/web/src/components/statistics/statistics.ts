import type { StatisticsDto } from '@ga-app/shared';

/** Everybody belongs to one country, so adding up the countries counts nobody twice. */
export function peoplePerInterval({
  timePoints,
  byCountry,
}: Pick<StatisticsDto, 'timePoints' | 'byCountry'>) {
  const series = Object.values(byCountry);
  return timePoints.map((start, index) => ({
    start,
    people: series.reduce((sum, values) => sum + (values[index] ?? 0), 0),
  }));
}

/** Most people first, then by name. */
export function ranking(people: Record<string, number>, nameOf: (group: string) => string) {
  return Object.entries(people)
    .map(([name, count]) => ({ key: name, label: nameOf(name), people: count }))
    .sort((a, b) => b.people - a.people || a.label.localeCompare(b.label));
}
