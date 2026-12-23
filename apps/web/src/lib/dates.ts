/** Formats an ISO timestamp in the given IANA time zone, falling back to the browser's own zone. */
export function formatDateTime(iso: string, timeZone?: string | null): string {
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };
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

/** Value for an <input type="datetime-local">, in the browser's time zone. */
export function toLocalInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/** The day only, in the given IANA time zone. */
export function formatDate(iso: string, timeZone?: string | null): string {
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'long' };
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

/** The time only, in the given IANA time zone. */
export function formatTime(iso: string, timeZone?: string | null): string {
  const options: Intl.DateTimeFormatOptions = { timeStyle: 'short' };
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
