/** Which column a table is sorted by. */
export interface Sort<By extends string> {
  by: By;
  direction: 'up' | 'down';
}

/** The first click on a column sorts it up, the second down, and the third brings the usual order back. */
export function nextSort<By extends string>(
  sort: Sort<By> | null | undefined,
  by: By,
): Sort<By> | null {
  if (sort?.by !== by) return { by, direction: 'up' };
  return sort.direction === 'up' ? { by, direction: 'down' } : null;
}
