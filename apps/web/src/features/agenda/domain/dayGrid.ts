/** Each row of the calendar. Short enough for an item of five minutes. */
export const SLOT_MINUTES = 5;
/** For an item of which nobody knows how long it takes. */
const DEFAULT_MINUTES = 15;

interface GridItem {
  id: string;
  /** In minutes since the day began. An item after midnight has more than a day has. */
  start: number;
  end: number | null;
}

/**
 * Where items go in a calendar with days beside each other, in rows of `SLOT_MINUTES` from
 * `firstMinute`, a whole hour. Two items of a day are never on top of each other.
 */
export function dayGrid(days: readonly (readonly GridItem[])[]) {
  const starts = days.flat().map(({ start }) => start);
  const firstMinute = starts.length > 0 ? Math.floor(Math.min(...starts) / 60) * 60 : 0;
  const toSlot = (minute: number) => (minute - firstMinute) / SLOT_MINUTES;
  let lastSlot = 0;
  const rows = new Map<string, { from: number; to: number }>();
  for (const items of days) {
    let free = 0;
    for (const { id, start, end } of [...items].sort((a, b) => a.start - b.start)) {
      const from = Math.max(free, Math.floor(toSlot(start)));
      const to = Math.max(from + 1, Math.ceil(toSlot(end ?? start + DEFAULT_MINUTES)));
      rows.set(id, { from, to });
      free = to;
    }
    lastSlot = Math.max(lastSlot, free);
  }
  const slotsPerHour = 60 / SLOT_MINUTES;
  return { firstMinute, hours: Math.ceil(lastSlot / slotsPerHour), rows };
}
