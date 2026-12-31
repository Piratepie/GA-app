import type { AgendaChangeItem } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { changedItems } from './changedItems';

const item = (id: string, extra: Partial<AgendaChangeItem> = {}): AgendaChangeItem => ({
  id,
  title: id,
  startsAt: null,
  minutes: null,
  ...extra,
});
const marks = (...agendas: Parameters<typeof changedItems>) =>
  changedItems(...agendas).map((change) => [change.id, change.marks]);

describe('changedItems', () => {
  it('has what is new, gone, renamed or at another time, and leaves out the rest', () => {
    expect(
      marks(
        [item('opening'), item('budget'), item('travel'), item('closing')],
        [
          item('opening', { minutes: 5 }),
          item('strategy'),
          item('travel', { title: 'Trips' }),
          item('closing'),
        ],
      ),
    ).toEqual([
      ['opening', ['retimed']],
      ['strategy', ['added']],
      ['travel', ['renamed']],
      ['budget', ['removed']],
    ]);
  });

  it('has another explanation', () => {
    const published = { ...item('budget'), description: 'Short', context: '<p>Long</p>' };
    const reworded = { ...published, context: '<p>Longer</p>' };
    expect(marks([published], [reworded])).toEqual([['budget', ['reworded']]]);
  });

  it('has only the item that moved, with its places, and not the ones that made room', () => {
    const order = (ids: string) => [...ids].map((id) => item(id));
    expect(changedItems(order('abcde'), order('eabcd'))).toMatchObject([
      { id: 'e', marks: ['moved'], before: { number: 5 }, after: { number: 1 } },
    ]);
    expect(changedItems(order('abc'), order('abc'))).toEqual([]);
  });
});
