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

/** The day only, in the given IANA time zone. */
export function formatDate(iso: string, timeZone?: string | null): string {
  return format(iso, { dateStyle: 'long' }, timeZone);
}

/** A short name for a day of an assembly, such as Fri 1 May, in the given IANA time zone. */
export function formatWeekday(iso: string, timeZone?: string | null): string {
  return format(iso, { weekday: 'short', day: 'numeric', month: 'short' }, timeZone);
}

/** The time only, in the given IANA time zone. */
export function formatTime(iso: string, timeZone?: string | null): string {
  return format(iso, { timeStyle: 'short' }, timeZone);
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
  const period = formatter(
    {
      ...(withDay ? { weekday: 'long', day: 'numeric', month: 'long' } : {}),
      hour: 'numeric',
      minute: '2-digit',
      ...(isElsewhere ? { timeZoneName: 'short' } : {}),
    },
    timeZone,
  );
  return end ? period.formatRange(new Date(start), new Date(end)) : period.format(new Date(start));
}

/** Value for an <input type="datetime-local">, in the browser's time zone. */
export function toLocalInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}
