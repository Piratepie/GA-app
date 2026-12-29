import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { formatDate, formatPeriod } from '@/lib/dates';
import { programmePosition } from './domain/position';

type Timed = Pick<AgendaItemDto, 'startsAt' | 'minutes'> &
  Partial<Pick<AgendaItemDto, 'id' | 'startedAt' | 'doneAt'>>;

/**
 * When each item starts and ends, as far as anybody knows now. An item starts when it really did,
 * else at the time the chair filled in, else when the one before it ends. So when an item takes
 * longer, those after it move along until the next time that was filled in. The end of an item that
 * has started does not move, because people come back from a break at that time.
 */
export function itemTimes(
  items: readonly Timed[],
  current?: { id: string | null; now: string },
): { startsAt: string | null; endsAt: string | null }[] {
  let previousEnd: string | null = null;
  return items.map((item) => {
    const startsAt: string | null = item.startedAt ?? item.startsAt ?? previousEnd;
    const endsAt =
      startsAt && item.minutes
        ? new Date(Date.parse(startsAt) + item.minutes * 60_000).toISOString()
        : null;
    // What comes after the current item cannot start in the past.
    const isLate = endsAt && current && item.id === current.id && endsAt < current.now;
    if (!item.doneAt) previousEnd = isLate ? current.now : endsAt;
    // An item that was done before its turn does not pull the ones after it forward.
    else if (!previousEnd || item.doneAt > previousEnd) previousEnd = item.doneAt;
    // Nothing starts in the past during a break either. That ends with the day.
    const isBreak = current?.id === null && item.doneAt?.slice(0, 10) === current.now.slice(0, 10);
    if (isBreak && previousEnd && previousEnd < current.now) previousEnd = current.now;
    return { startsAt, endsAt };
  });
}

export const ItemState = { Done: 'done', Current: 'current', ToCome: 'toCome' } as const;
export type ItemState = (typeof ItemState)[keyof typeof ItemState];

export function itemState(
  { isDone }: Pick<AgendaItemDto, 'isDone'>,
  isCurrent: boolean,
): ItemState {
  if (isCurrent) return ItemState.Current;
  return isDone ? ItemState.Done : ItemState.ToCome;
}

/** How many minutes an item really took, or takes until now. Null when it never started. */
export function itemMinutes(
  { startedAt, doneAt }: Pick<AgendaItemDto, 'startedAt' | 'doneAt'>,
  isCurrent: boolean,
  now: string,
): number | null {
  const end = isCurrent ? now : doneAt;
  if (!startedAt || !end || end < startedAt) return null;
  return Math.round((Date.parse(end) - Date.parse(startedAt)) / 60_000);
}

/** More than this is no delay: the item was taken up on another day, or to try the app out. */
const MAX_DELAY_MINUTES = 12 * 60;

/** How many minutes later than planned. Negative when it is early, and null when nobody can say. */
function delayBetween(planned: string | null, real: string | null): number | null {
  if (!planned || !real) return null;
  const minutes = Math.round((Date.parse(real) - Date.parse(planned)) / 60_000);
  return Math.abs(minutes) < MAX_DELAY_MINUTES ? minutes : null;
}

/** What the chair filled in, as if every item takes exactly as long as planned. */
const plannedTimes = (items: readonly AgendaItemDto[]) =>
  itemTimes(items.map(({ startsAt, minutes }) => ({ startsAt, minutes })));

export type AgendaTime = ReturnType<typeof agendaTimes>[number];

/** `itemTimes` for the agenda as it goes on, next to what was planned. */
export function agendaTimes(agenda: AgendaDto) {
  const planned = plannedTimes(agenda.items);
  return itemTimes(agenda.items, { id: agenda.currentItemId, now: agenda.now }).map(
    (time, index) => {
      const plan = planned[index] ?? { startsAt: null, endsAt: null };
      return { ...time, planned: plan, delay: delayBetween(plan.startsAt, time.startsAt) };
    },
  );
}

/** How late the assembly is now: when the current item will end, or during a break the next one starts. */
export function agendaDelay(agenda: AgendaDto): number | null {
  const times = agendaTimes(agenda);
  const { current, next } = programmePosition(agenda);
  const item = current ?? next;
  const time = item && times[agenda.items.indexOf(item)];
  if (!time) return null;
  const isEndKnown = current && time.endsAt && time.planned.endsAt;
  // Without a time in the plan, only the item itself can take longer than it should.
  if (!time.planned.startsAt) {
    const minutes = current && time.endsAt ? delayBetween(time.endsAt, agenda.now) : null;
    return minutes !== null && minutes > 0 ? minutes : null;
  }
  const [planned, expected] = isEndKnown
    ? [time.planned.endsAt, time.endsAt]
    : [time.planned.startsAt, time.startsAt];
  // Before the assembly starts, nothing is late yet.
  if (!agenda.items.some(({ startedAt }) => startedAt)) return null;
  const isPast = expected && expected < agenda.now && (isEndKnown || !current);
  return delayBetween(planned, isPast ? agenda.now : expected);
}

/**
 * A moment on the day of each item. An item without a time belongs to the day of the one before it,
 * or else to the first day. When nobody planned a time, the day on which it really started counts. Null
 * while there is neither.
 */
function itemDays(items: readonly AgendaItemDto[]): (string | null)[] {
  const isPlanned = items.some((item) => item.startsAt);
  const dateOf = (item: AgendaItemDto) => (isPlanned ? item.startsAt : item.startedAt);
  let day = items.map(dateOf).find(Boolean) ?? null;
  return items.map((item) => {
    day = dateOf(item) ?? day;
    return day;
  });
}

/** The days of the assembly, and the items of the one to show. */
export function agendaDays(agenda: AgendaDto, timeZone: string, chosenItemId: string | null) {
  const dates = itemDays(agenda.items);
  const dayOf = (index: number) => {
    const date = dates[index];
    return date ? formatDate(date, timeZone) : null;
  };
  const rows = agenda.items.map((item, index) => ({ item, index, day: dayOf(index) }));
  const dayOfItem = (id: string | null) => rows.find((row) => row.item.id === id)?.day;
  const today = formatDate(agenda.now, timeZone);
  const shown =
    dayOfItem(chosenItemId) ??
    dayOfItem(agenda.currentItemId) ??
    (rows.find((row) => row.day === today) ?? rows.find((row) => !row.item.isDone) ?? rows[0])
      ?.day ??
    null;
  const firstOfDays = rows.filter(
    (row, place) => rows.findIndex((other) => other.day === row.day) === place,
  );
  return {
    shown,
    days: firstOfDays
      .map(({ item, day, index }) => ({
        day,
        date: dates[index] ?? '',
        firstItemId: item.id,
        count: rows.filter((row) => row.day === day).length,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    rows: rows.filter((row) => row.day === shown),
  };
}

/** When a day starts and ends as far as anybody knows now, and how much of it is done. */
export function daySummary(agenda: AgendaDto, rows: readonly { index: number }[]) {
  const times = agendaTimes(agenda);
  const ofDay = rows.flatMap(({ index }) => {
    const item = agenda.items[index];
    const time = times[index];
    return item && time ? [{ item, time }] : [];
  });
  const last = ofDay.at(-1);
  return {
    startsAt: ofDay.find(({ time }) => time.startsAt)?.time.startsAt ?? null,
    endsAt: (last?.item.isDone ? last.item.doneAt : last?.time.endsAt) ?? null,
    done: ofDay.filter(({ item }) => item.isDone).length,
    total: ofDay.length,
  };
}

/** The current item, the one after it, and their times as text. */
export function currentAndNext(agenda: AgendaDto, timeZone: string) {
  const times = agendaTimes(agenda);
  const { current, next, number } = programmePosition(agenda);
  const index = number - 1;
  const currentTime = times[index];
  const nextStart = next && times[agenda.items.indexOf(next)]?.startsAt;
  // A time that has passed tells nobody when to be back.
  const isAhead = nextStart && Date.parse(nextStart) > Date.parse(agenda.now);
  const isToday = isAhead && formatDate(nextStart, timeZone) === formatDate(agenda.now, timeZone);
  return {
    index,
    current,
    currentTime:
      currentTime?.startsAt && formatPeriod(currentTime.startsAt, currentTime.endsAt, timeZone),
    next,
    nextTime: isAhead && formatPeriod(nextStart, null, timeZone, !isToday),
  };
}
