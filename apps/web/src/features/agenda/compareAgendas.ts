import type { AgendaChangeItem } from '@ga-app/shared';
import { diffArrays } from 'diff';

export type Mark = 'removed' | 'added' | 'moved' | 'renamed' | 'retimed';
export type MarkedItem = AgendaChangeItem & { marks: Mark[] };

/** Both agendas, with what is different about each item. */
export function compareAgendas(
  before: readonly AgendaChangeItem[],
  after: readonly AgendaChangeItem[],
): { before: MarkedItem[]; after: MarkedItem[] } {
  const earlier = new Map(before.map((item) => [item.id, item]));
  const remaining = new Set(after.map((item) => item.id));
  // The fewest items that have to move to get from one order to the other
  const moved = new Set(
    diffArrays(
      before.map((item) => item.id),
      after.map((item) => item.id),
    )
      .filter((part) => part.added)
      .flatMap((part) => part.value),
  );
  const marksOf = (item: AgendaChangeItem): Mark[] => {
    const old = earlier.get(item.id);
    if (!old) return ['added'];
    const marks: Mark[] = [];
    if (moved.has(item.id)) marks.push('moved');
    if (old.title !== item.title) marks.push('renamed');
    if (old.startsAt !== item.startsAt || old.minutes !== item.minutes) marks.push('retimed');
    return marks;
  };
  return {
    before: before.map((item) => ({ ...item, marks: remaining.has(item.id) ? [] : ['removed'] })),
    after: after.map((item) => ({ ...item, marks: marksOf(item) })),
  };
}
