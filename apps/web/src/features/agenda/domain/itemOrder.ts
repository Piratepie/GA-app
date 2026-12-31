/** An item of the day that is shown, with its place in the whole agenda. */
interface Row {
  index: number;
  item: { startsAt: string | null };
}
interface Items {
  items: readonly { id: string }[];
}

/** The new order after an item changed places with the one above or below it. */
export function movedItem(
  { items }: Items,
  rows: readonly Row[],
  row: number,
  by: -1 | 1,
): { id: string; itemIds: string[] } | null {
  const from = rows[row]?.index ?? 0;
  const to = rows[row + by]?.index ?? from + by;
  const itemIds = items.map((item) => item.id);
  const [id] = itemIds.splice(from, 1);
  if (!id) return null;
  itemIds.splice(to, 0, id);
  return { id, itemIds };
}

/**
 * An item with a time cannot leave its day, and the first one of a day stays first. Otherwise the
 * items without a time, which follow the one before them, would end up on another day.
 */
export function canMoveItem(
  { items }: Items,
  rows: readonly Row[],
  row: number,
  by: -1 | 1,
): boolean {
  const { item, index = 0 } = rows[row] ?? {};
  if (!items[index + by]) return false;
  return !item?.startsAt || (rows[row + by] !== undefined && (row > 0 || index === 0));
}
