import { expect, it } from 'vitest';
import { dayGrid } from './dayGrid';

const item = (id: string, start: number, end: number | null) => ({ id, start, end });

it('starts at a whole hour and gives each item the rows of its time', () => {
  const { firstMinute, hours, rows } = dayGrid([
    [item('opening', 9 * 60 + 10, 9 * 60 + 40)],
    [item('budget', 10 * 60, 11 * 60 + 5)],
  ]);
  expect([firstMinute, hours]).toEqual([9 * 60, 3]);
  expect(rows.get('opening')).toEqual({ from: 2, to: 8 });
  expect(rows.get('budget')).toEqual({ from: 12, to: 25 });
});

it('never puts two items of a day on top of each other', () => {
  const { rows } = dayGrid([
    [item('second', 600, 630), item('first', 600, 615), item('last', 610, null)],
  ]);
  const sorted = [...rows.values()].sort((a, b) => a.from - b.from);
  for (const [index, row] of sorted.entries()) {
    expect(row.to).toBeGreaterThan(row.from);
    expect(row.from).toBeGreaterThanOrEqual(sorted[index - 1]?.to ?? 0);
  }
});

it('has no rows without items', () => {
  expect(dayGrid([[]])).toMatchObject({ hours: 0 });
});
