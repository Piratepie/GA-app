import { type CalendarItemDto, dayIn } from '@ga-app/shared';
import ICAL from 'ical.js';
import { titleOf } from './texts.js';

interface FeedOptions {
  name: string;
  /** Address of a page of the app. */
  urlOf: (path: string) => string;
  timezone: string;
  now: Date;
}

/** The calendar as an iCal file, for Google Calendar, Apple Calendar, Outlook and others. */
export function toIcal(
  items: CalendarItemDto[],
  { name, urlOf, timezone, now }: FeedOptions,
): string {
  const calendar = new ICAL.Component('vcalendar');
  const properties = {
    version: '2.0',
    prodid: '-//ESN Assembly//Calendar//EN',
    // How often to look for changes. Google decides that by itself.
    'x-published-ttl': 'PT1H',
  };
  for (const [key, value] of Object.entries(properties)) calendar.addPropertyWithValue(key, value);
  // Not a standard property, so ical.js has to hear that it is text with things to escape
  const calendarName = new ICAL.Property('x-wr-calname');
  calendarName.resetType('text');
  calendarName.setValue(name);
  calendar.addProperty(calendarName);
  const host = new URL(urlOf('/')).hostname;

  for (const item of items) {
    const url = urlOf(pathOf(item, timezone));
    const event = new ICAL.Component('vevent');
    event.addPropertyWithValue('uid', `${item.id}@${host}`);
    event.addPropertyWithValue('dtstamp', moment(now));
    event.addPropertyWithValue('summary', titleOf(item));
    const start = new Date(item.startsAt);
    const end = new Date(item.endsAt ?? item.startsAt);
    if (item.isAllDay) {
      // iCal wants the day after the last one
      end.setUTCDate(end.getUTCDate() + 1);
      event.addPropertyWithValue('dtstart', day(start));
      event.addPropertyWithValue('dtend', day(end));
    } else {
      event.addPropertyWithValue('dtstart', moment(start));
      if (end > start) event.addPropertyWithValue('dtend', moment(end));
    }
    if (item.location) event.addPropertyWithValue('location', item.location);
    event.addPropertyWithValue(
      'description',
      [item.action, item.target, item.eventName, item.calendarName, url].filter(Boolean).join('\n'),
    );
    event.addPropertyWithValue('url', url);
    // A deadline or a task does not make somebody busy
    if (item.type !== 'EVENT' || item.isAllDay) event.addPropertyWithValue('transp', 'TRANSPARENT');
    calendar.addSubcomponent(event);
  }
  return `${calendar.toString()}\r\n`;
}

const moment = (date: Date) => ICAL.Time.fromJSDate(date, true);
const day = (date: Date) => ICAL.Time.fromDateString(date.toISOString().slice(0, 10));

function pathOf({ id, source, startsAt, isAllDay }: CalendarItemDto, timezone: string): string {
  if (source === 'MANUAL' || source === 'GOOGLE') return `/calendar/${id}`;
  return `/calendar?day=${isAllDay ? startsAt.slice(0, 10) : dayIn(timezone, new Date(startsAt))}`;
}
