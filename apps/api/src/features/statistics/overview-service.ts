import type { StatisticsOverviewDto, StatisticsOverviewQuery } from '@ga-app/shared';
import type { CurrentUser } from '../../core/permissions/index.js';
import { computeHourBucket } from '../../core/statistics/recorder.js';
import type { OverviewRepository } from './overview-repository.js';
import { groupsToHide } from './privacy.js';
import type { StatisticsRepository } from './repository.js';
import { INTERVAL_LENGTH, INTERVAL_START_SUFFIX, listIntervals } from './service.js';

const HOUR_MS = 60 * 60_000;
const MOST_READ_COUNT = 10;

interface Group {
  name: string;
  country: string;
  accounts: number;
  people: number;
}

export class OverviewService {
  constructor(
    private readonly repo: OverviewRepository,
    private readonly statistics: Pick<StatisticsRepository, 'smallestGroup'>,
  ) {}

  async query(
    { entityType, granularity, ...query }: StatisticsOverviewQuery,
    actor: CurrentUser,
  ): Promise<StatisticsOverviewDto> {
    const now = new Date();
    const period = { since: new Date(query.since), to: new Date(query.to) };
    const intervals = listIntervals(period.since, period.to, granularity);
    const reads = {
      entityType,
      firstHour: computeHourBucket(period.since),
      lastHour: computeHourBucket(period.to),
    };
    const [
      { people, returning },
      before,
      timeline,
      perCountry,
      perSection,
      accountsPerSection,
      newAccounts,
      byType,
      mostRead,
      activity,
      turnout,
      smallestGroup,
    ] = await Promise.all([
      this.repo.people(reads),
      this.repo.people({ entityType, ...hoursBefore(period.since, period.to) }),
      this.repo.timeline(reads, INTERVAL_LENGTH[granularity]),
      this.repo.peoplePerCountry(reads),
      this.repo.peoplePerSection(reads),
      this.repo.accountsPerSection(),
      this.repo.newAccounts(period),
      this.repo.peoplePerType({ ...reads, entityType: undefined }),
      this.repo.mostRead(reads, now, MOST_READ_COUNT),
      this.repo.activity(period),
      actor.permissions.has('voting.view') ? this.repo.turnout(period, now) : null,
      this.statistics.smallestGroup(),
    ]);

    const peopleIn = new Map(timeline.map((row) => [row.interval, row.people]));
    const accountsPerCountry = accountsPerSection.map((row) => ({ ...row, name: row.country }));
    const countries = combine(
      accountsPerCountry,
      perCountry.map((row) => ({ ...row, country: row.name })),
    );
    const sections = combine(accountsPerSection, perSection);
    const guarded = guard(countries, sections, smallestGroup);
    return {
      timeline: intervals.map((interval) => ({
        start: interval + INTERVAL_START_SUFFIX[granularity],
        people: peopleIn.get(interval) ?? 0,
      })),
      people,
      peopleBefore: before.people,
      peopleReturning: returning,
      readerCountries: countWithReaders(guarded.countries),
      readerSections: countWithReaders(guarded.sections),
      accounts: countries.reduce((sum, { accounts }) => sum + accounts, 0),
      newAccounts,
      smallestGroup,
      ...guarded,
      byType,
      mostRead,
      activity,
      turnout,
    };
  }
}

export const countWithReaders = (groups: ReadonlyArray<{ name: string; people: number | null }>) =>
  groups.filter(({ name, people }) => name !== '' && people !== null && people > 0).length;

/** The same number of hours, right before the first one. */
export function hoursBefore(since: Date, to: Date) {
  const first = Math.floor(since.getTime() / HOUR_MS);
  const hours = Math.floor(to.getTime() / HOUR_MS) - first + 1;
  return {
    firstHour: computeHourBucket(new Date((first - hours) * HOUR_MS)),
    lastHour: computeHourBucket(new Date((first - 1) * HOUR_MS)),
  };
}

/** One row per name and country, for members and readers. Somebody can have moved since they read. */
function combine(
  accounts: ReadonlyArray<Omit<Group, 'people'>>,
  readers: ReadonlyArray<Omit<Group, 'accounts'>>,
): Group[] {
  const groups = new Map<string, Group>();
  const groupOf = ({ name, country }: Pick<Group, 'name' | 'country'>) => {
    const key = JSON.stringify([country, name]);
    const group = groups.get(key) ?? { name, country, accounts: 0, people: 0 };
    groups.set(key, group);
    return group;
  };
  for (const row of accounts) groupOf(row).accounts += row.accounts;
  for (const row of readers) groupOf(row).people += row.people;
  return [...groups.values()];
}

/** Sections are checked per country: the number of the country minus the others would give one away. */
function guard(countries: readonly Group[], sections: readonly Group[], smallestGroup: number) {
  const hiddenCountries = groupsToHide(countries, smallestGroup);
  const sectionRows = countries.flatMap(({ name: country }) => {
    const group = sections.filter((section) => section.country === country);
    const hidden = groupsToHide(group, smallestGroup);
    return group.map((section) => ({
      ...section,
      people: hiddenCountries.has(country) || hidden.has(section.name) ? null : section.people,
    }));
  });
  return {
    countries: countries
      .map(({ name, accounts, people }) => ({
        name,
        accounts,
        people: hiddenCountries.has(name) ? null : people,
      }))
      .sort(mostPeopleFirst),
    sections: sectionRows.sort(mostPeopleFirst),
  };
}

/** Rows without a number are in order of members, so their order says nothing about readers. */
function mostPeopleFirst(
  a: { name: string; accounts: number; people: number | null },
  b: { name: string; accounts: number; people: number | null },
): number {
  return (
    (b.people ?? -1) - (a.people ?? -1) || b.accounts - a.accounts || a.name.localeCompare(b.name)
  );
}
