import type { AgendaChangeItem } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { compareAgendas } from './compareAgendas';

const item = (id: string, extra: Partial<AgendaChangeItem> = {}): AgendaChangeItem => ({
  id,
  title: id,
  startsAt: null,
  minutes: null,
  ...extra,
});
const marks = (items: { id: string; marks: string[] }[]) =>
  Object.fromEntries(items.filter((row) => row.marks.length).map((row) => [row.id, row.marks]));

describe('compareAgendas', () => {
  it('marks what is new, gone, renamed or at another time', () => {
    const result = compareAgendas(
      [item('opening'), item('budget'), item('travel')],
      [item('opening', { minutes: 5 }), item('strategy'), item('travel', { title: 'Trips' })],
    );
    expect(marks(result.before)).toEqual({ budget: ['removed'] });
    expect(marks(result.after)).toEqual({
      opening: ['retimed'],
      strategy: ['added'],
      travel: ['renamed'],
    });
  });

  it('marks another explanation', () => {
    const published = { ...item('budget'), description: 'Short', context: '<p>Long</p>' };
    const reworded = { ...published, context: '<p>Longer</p>' };
    expect(marks(compareAgendas([published], [reworded]).after)).toEqual({ budget: ['reworded'] });
  });

  it('marks only the item that moved, not the ones that made room', () => {
    const order = (ids: string) => [...ids].map((id) => item(id));
    expect(marks(compareAgendas(order('abcde'), order('eabcd')).after)).toEqual({ e: ['moved'] });
    expect(marks(compareAgendas(order('abc'), order('abc')).after)).toEqual({});
  });
});
