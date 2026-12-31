import { describe, expect, it } from 'vitest';
import { canMoveItem, movedItem } from './itemOrder';

const agenda = { items: ['a', 'b', 'c', 'd'].map((id) => ({ id })) };
const row = (index: number, startsAt: string | null = null) => ({ index, item: { startsAt } });

describe('the order of the agenda', () => {
  it('changes places with the item beside it', () => {
    const rows = [row(0), row(1), row(2), row(3)];
    expect(movedItem(agenda, rows, 1, 1)).toEqual({ id: 'b', itemIds: ['a', 'c', 'b', 'd'] });
    expect(movedItem(agenda, rows, 1, -1)?.itemIds).toEqual(['b', 'a', 'c', 'd']);
  });

  it('goes to another day from the edge of a day', () => {
    expect(movedItem(agenda, [row(2), row(3)], 0, -1)?.itemIds).toEqual(['a', 'c', 'b', 'd']);
  });

  it('does not go past the start or the end', () => {
    const rows = [row(0), row(1), row(2), row(3)];
    expect(canMoveItem(agenda, rows, 0, -1)).toBe(false);
    expect(canMoveItem(agenda, rows, 3, 1)).toBe(false);
    expect(canMoveItem(agenda, rows, 0, 1)).toBe(true);
  });

  it('keeps an item with a time on its day', () => {
    const secondDay = [row(2, '2026-04-18T09:00:00Z'), row(3)];
    expect(canMoveItem(agenda, secondDay, 0, -1)).toBe(false);
    expect(canMoveItem(agenda, secondDay, 1, -1)).toBe(true);
  });
});
