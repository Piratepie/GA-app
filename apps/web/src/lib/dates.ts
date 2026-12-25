/** Falls back to the browser's own zone when it does not know the given IANA time zone. */
function format(
  iso: string,
  options: Intl.DateTimeFormatOptions,
  timeZone: string | null | undefined,
): string {
  const date = new Date(iso);
  try {
    return new Intl.DateTimeFormat(undefined, {
      ...options,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }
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

/** The time only, in the given IANA time zone. */
export function formatTime(iso: string, timeZone?: string | null): string {
  return format(iso, { timeStyle: 'short' }, timeZone);
}

/** Value for an <input type="datetime-local">, in the browser's time zone. */
export function toLocalInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}
