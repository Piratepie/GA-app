/** Falls back to the browser's own zone when it does not know the given IANA time zone. */
function formatter(
  options: Intl.DateTimeFormatOptions,
  timeZone: string | null | undefined,
): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat(undefined, { ...options, ...(timeZone ? { timeZone } : {}) });
  } catch {
    return new Intl.DateTimeFormat(undefined, options);
  }
}

function format(
  iso: string,
  options: Intl.DateTimeFormatOptions,
  timeZone: string | null | undefined,
): string {
  return formatter(options, timeZone).format(new Date(iso));
}

/** Formats an ISO timestamp in the given IANA time zone. */
export function formatDateTime(iso: string, timeZone?: string | null): string {
  return format(iso, { dateStyle: 'medium', timeStyle: 'short' }, timeZone);
}

/** With the weekday, for a deadline that nobody may misread. Show the time zone next to it. */
export function formatDeadline(iso: string, timeZone?: string | null): string {
  return format(iso, { dateStyle: 'full', timeStyle: 'short' }, timeZone);
}

/** As short as it can be next to a post: the time today, and the day before that. */
export function formatMoment(iso: string, timeZone?: string | null, now = new Date()): string {
  return isToday(iso, timeZone, now)
    ? formatTime(iso, timeZone)
    : format(iso, { day: 'numeric', month: 'short' }, timeZone);
}

/** When something opens or closes: only the time when that is today. */
export function formatOpening(iso: string, timeZone?: string | null, now = new Date()): string {
  return isToday(iso, timeZone, now) ? formatTime(iso, timeZone) : formatDateTime(iso, timeZone);
}

function isToday(iso: string, timeZone: string | null | undefined, now: Date): boolean {
  const day = (date: string) => format(date, { dateStyle: 'short' }, timeZone);
  return day(iso) === day(now.toISOString());
}

/** The day only, in the given IANA time zone. */
export function formatDate(iso: string, timeZone?: string | null): string {
  return format(iso, { dateStyle: 'long' }, timeZone);
}

/** The day with its weekday, such as Friday 1 May 2027, in the given IANA time zone. */
export function formatFullDay(iso: string, timeZone?: string | null): string {
  return format(iso, { dateStyle: 'full' }, timeZone);
}

/** A short name for a day of an assembly, such as Fri 1 May, in the given IANA time zone. */
export function formatWeekday(iso: string, timeZone?: string | null): string {
  return format(iso, { weekday: 'short', day: 'numeric', month: 'short' }, timeZone);
}

/** The time only, in the given IANA time zone. */
export function formatTime(iso: string, timeZone?: string | null): string {
  return format(iso, { timeStyle: 'short' }, timeZone);
}

/** How many minutes a day has had at a moment, in the given IANA time zone. */
export function minuteOfDay(iso: string, timeZone?: string | null): number {
  const parts = formatter({ hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }, timeZone)
    .formatToParts(new Date(iso))
    .map(({ type, value }) => [type, Number(value)] as const);
  const { hour = 0, minute = 0 } = Object.fromEntries(parts);
  return hour * 60 + minute;
}

/**
 * A start with its end, if that is known. Somebody whose own clock is different also reads the time
 * zone, because they would come at the wrong moment.
 */
export function formatPeriod(
  start: string,
  end: string | null,
  timeZone: string,
  withDay = false,
): string {
  const isElsewhere = formatTime(start) !== formatTime(start, timeZone);
  if (!end && !withDay && !isElsewhere) return formatTime(start, timeZone);
  const period = formatter(
    {
      ...(withDay ? { weekday: 'long', day: 'numeric', month: 'long' } : {}),
      hour: 'numeric',
      minute: '2-digit',
      ...(isElsewhere ? { timeZoneName: 'short' } : {}),
    },
    timeZone,
  );
  if (!end) return period.format(new Date(start));
  // The browser would add both dates to something that goes on after midnight.
  if (!withDay && formatDate(start, timeZone) !== formatDate(end, timeZone)) {
    const time = (iso: string) =>
      isElsewhere ? period.format(new Date(iso)) : formatTime(iso, timeZone);
    return `${time(start)} – ${time(end)}`;
  }
  return period.formatRange(new Date(start), new Date(end));
}

/** Value for an <input type="datetime-local">, in the browser's time zone. */
export function toLocalInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}
