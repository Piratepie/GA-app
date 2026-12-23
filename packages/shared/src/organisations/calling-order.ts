interface Seat {
  voterIdentifier: string;
  label: string;
}

/**
 * The order in which seats are called out: by name, beginning at the organisation that was picked
 * for the event, and after Z on from A. Null when that organisation has no seat in the list, for
 * example because the seats are Sections.
 */
export function callingOrder<T extends Seat>(
  seats: readonly T[],
  start: { code: string; name: string },
): T[] | null {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const sorted = [...seats].sort((a, b) => a.label.localeCompare(b.label));
  const byCode = sorted.findIndex((seat) => same(seat.voterIdentifier, start.code));
  const index = byCode >= 0 ? byCode : sorted.findIndex((seat) => same(seat.label, start.name));
  return index < 0 ? null : [...sorted.slice(index), ...sorted.slice(0, index)];
}
