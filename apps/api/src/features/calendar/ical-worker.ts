import { parentPort, workerData } from 'node:worker_threads';
import ICAL from 'ical.js';
import type { IcalEvent, IcalInput } from './ical.js';

/*
 * Reads a calendar in a thread of its own, see ical.ts. In the tests Node.js runs this file as it
 * is, so it can import packages and types, but no other files.
 */

/** More than a full calendar needs, and little enough to store and show. */
const MAX_EVENTS = 5000;
/** For a repeating event that started long ago. */
const MAX_REPEATS = 20_000;

const HIDDEN_CLASSES = ['PRIVATE', 'CONFIDENTIAL'];

const { text, from, to } = workerData as IcalInput;

const EVENT = /^BEGIN:VEVENT\r?$[\s\S]*?^END:VEVENT\r?$/gm;

/** For a time zone that the file names, but does not describe. */
class NamedZone extends ICAL.Timezone {
  private readonly format: Intl.DateTimeFormat;

  constructor(name: string) {
    super({ tzid: name, component: '' });
    this.format = new Intl.DateTimeFormat('en', { timeZone: name, timeZoneName: 'longOffset' });
  }

  override utcOffset(time: ICAL.Time): number {
    const local = Date.UTC(
      time.year,
      time.month - 1,
      time.day,
      time.hour,
      time.minute,
      time.second,
    );
    return this.offsetAt(local - this.offsetAt(local) * 1000);
  }

  /** In seconds, from a text such as GMT+02:00. */
  private offsetAt(moment: number): number {
    const parts = this.format.formatToParts(moment);
    const name = parts.find(({ type }) => type === 'timeZoneName')?.value ?? '';
    const [, sign, hours, minutes] = /([+-])(\d\d):(\d\d)/.exec(name) ?? [];
    const seconds = Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60;
    return sign === '-' ? -seconds : seconds;
  }
}

function addNamedZones(): void {
  const names = new Set([...text.matchAll(/;TZID="?([^":;\r\n]+)/g)].map(([, name]) => name));
  for (const name of names) {
    try {
      if (name) ICAL.TimezoneService.register(new NamedZone(name), name);
    } catch {
      // Not a name that anybody knows. Its events are left out, see toEvent.
    }
  }
}

/** Whole days are at 00:00 UTC, like everywhere in the calendar of the app. */
const toDate = (time: ICAL.Time) => new Date(time.toUnixTime() * 1000);

function toEvent(
  event: ICAL.Event,
  startDate: ICAL.Time,
  endDate: ICAL.Time,
  repeat: string,
): IcalEvent | null {
  const zone = event.component.getFirstProperty('dtstart')?.getFirstParameter('tzid');
  // Without a time zone the app would show a wrong time, which is worse than none
  if (zone && !startDate.isDate && startDate.zone === ICAL.Timezone.localTimezone) return null;
  const startsAt = toDate(startDate);
  const isAllDay = startDate.isDate;
  let endsAt = toDate(endDate);
  // iCal gives the day after the last one
  if (isAllDay) endsAt.setUTCDate(endsAt.getUTCDate() - 1);
  if (endsAt < startsAt) endsAt = startsAt;
  if (startsAt >= to || endsAt < from) return null;

  const textOf = (name: string) => String(event.component.getFirstPropertyValue(name) ?? '');
  // Google exports what its owner marked as private too
  if (HIDDEN_CLASSES.includes(textOf('class').toUpperCase())) return null;
  if (textOf('status').toUpperCase() === 'CANCELLED') return null;
  return {
    key: `${event.uid}\n${repeat}`,
    name: textOf('summary').trim(),
    location: textOf('location').trim(),
    description: textOf('description').trim(),
    startsAt,
    endsAt: endsAt > startsAt ? endsAt : null,
    isAllDay,
  };
}

function* eventsOf(master: ICAL.Event | undefined, changed: ICAL.Event[]): Generator<IcalEvent> {
  if (!master?.isRecurring()) {
    for (const event of master ? [master, ...changed] : changed) {
      const repeat = event.recurrenceId?.toString() ?? '';
      const found = toEvent(event, event.startDate, event.endDate, repeat);
      if (found) yield found;
    }
    return;
  }
  for (const event of changed) master.relateException(event);
  const repeats = master.iterator();
  for (let count = 0; count < MAX_REPEATS; count += 1) {
    const time = repeats.next();
    if (!time || toDate(time) >= to) return;
    const { item, startDate, endDate, recurrenceId } = master.getOccurrenceDetails(time);
    const found = toEvent(item, startDate, endDate, recurrenceId.toString());
    if (found) yield found;
  }
}

/** One by one, so that an event that cannot be read does not hide the others. */
function componentsOf(calendar: ICAL.Component): ICAL.Component[] {
  return [...text.matchAll(EVENT)].flatMap(([block]) => {
    try {
      const component = new ICAL.Component(ICAL.parse(block));
      // It finds the time zones by way of the calendar
      calendar.addSubcomponent(component);
      return [component];
    } catch {
      return [];
    }
  });
}

function readEvents(): IcalEvent[] {
  addNamedZones();
  const calendar = new ICAL.Component(
    ICAL.parse(text.replace(EVENT, '').replace(/(\r?\n)+/g, '\n')),
  );
  const byUid = new Map<string, { master?: ICAL.Event; changed: ICAL.Event[] }>();
  for (const component of componentsOf(calendar)) {
    const event = new ICAL.Event(component, { exceptions: [] });
    if (!event.uid) continue;
    const series = byUid.get(event.uid) ?? { changed: [] };
    byUid.set(event.uid, series);
    if (event.isRecurrenceException()) series.changed.push(event);
    else series.master = event;
  }
  const events = new Map<string, IcalEvent>();
  for (const { master, changed } of byUid.values()) {
    try {
      for (const event of eventsOf(master, changed)) events.set(event.key, event);
    } catch {
      // The same: the others still count
    }
  }
  return mostUseful([...events.values()]);
}

/** When there are too many, the oldest go first. */
function mostUseful(events: IcalEvent[]): IcalEvent[] {
  const now = new Date();
  const upcoming = events.filter(({ startsAt, endsAt }) => (endsAt ?? startsAt) >= now);
  if (upcoming.length > MAX_EVENTS) throw new Error('Too many events');
  const sorted = events.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return sorted.slice(-MAX_EVENTS);
}

parentPort?.postMessage(readEvents());
