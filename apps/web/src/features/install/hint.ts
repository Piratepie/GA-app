const STORAGE_KEY = 'install-hint';
const ADDED = 'added';
const DAY_MS = 24 * 60 * 60_000;

/** After closing it this often, the hint stays away. */
export const MOST_CLOSINGS = 3;
const PAUSE_DAYS = 30;
const DAYS_BEFORE_ASSEMBLY = 7;

/** When somebody closed the hint on this device, or `added` once they say that they have the app. */
export type HintHistory = Date[] | typeof ADDED;

export function readHintHistory(): HintHistory {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) ?? '';
    if (stored === ADDED) return ADDED;
    return stored
      .split(',')
      .map((moment) => new Date(moment))
      .filter((moment) => !Number.isNaN(moment.getTime()));
  } catch {
    return [];
  }
}

export function saveHintHistory(history: HintHistory) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      history === ADDED ? ADDED : history.map((moment) => moment.toISOString()).join(','),
    );
  } catch {
    // Storage is blocked: the hint comes back when the page is loaded again
  }
}

const reminderStart = (startsOn: string) =>
  new Date(startsOn).getTime() - DAYS_BEFORE_ASSEMBLY * DAY_MS;

/** From a week before the first day of an assembly until the end of that day. */
export function isAssemblyNear(startsOn: string | null | undefined, now: Date): startsOn is string {
  if (!startsOn) return false;
  return now.getTime() >= reminderStart(startsOn) && startsOn >= now.toISOString().slice(0, 10);
}

/**
 * Somebody who closes the hint sees it again after a month, or once in the week before an assembly,
 * because that is when the app starts to matter to them.
 */
export function isHintDue(
  history: HintHistory,
  startsOn: string | null | undefined,
  now: Date,
): boolean {
  if (history === ADDED || history.length >= MOST_CLOSINGS) return false;
  const last = history.at(-1);
  if (!last) return true;
  if (now.getTime() - last.getTime() >= PAUSE_DAYS * DAY_MS) return true;
  return isAssemblyNear(startsOn, now) && last.getTime() < reminderStart(startsOn);
}
