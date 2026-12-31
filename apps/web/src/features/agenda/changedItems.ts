import type { AgendaChangeItem, PublishedAgendaItem } from '@ga-app/shared';
import { diffArrays } from 'diff';

type Mark = 'removed' | 'added' | 'moved' | 'renamed' | 'retimed' | 'reworded' | 'relinked';
/** What the team published also has the explanation of each item. */
type Item = AgendaChangeItem & Partial<PublishedAgendaItem>;
/** An item with its number on that agenda. */
export type NumberedItem = Item & { number: number };
export interface ChangedItem {
  id: string;
  marks: Mark[];
  before: NumberedItem | undefined;
  after: NumberedItem | undefined;
}

/** Only the team gets these, and not of copies from before the app kept them. */
const LINKS = ['proposalId', 'topicId', 'votingSessionId'] as const;

const numbered = (items: readonly Item[]) =>
  new Map(items.map((item, index) => [item.id, { ...item, number: index + 1 }]));

/** Only the items that differ, in the order of the new agenda, and then the ones that are gone. */
export function changedItems(before: readonly Item[], after: readonly Item[]): ChangedItem[] {
  const earlier = numbered(before);
  const later = numbered(after);
  // The fewest items that have to move to get from one order to the other
  const moved = new Set(
    diffArrays([...earlier.keys()], [...later.keys()])
      .filter((part) => part.added)
      .flatMap((part) => part.value),
  );
  const marksOf = (item: Item): Mark[] => {
    const old = earlier.get(item.id);
    if (!old) return ['added'];
    const marks: Mark[] = [];
    if (moved.has(item.id)) marks.push('moved');
    if (old.title !== item.title) marks.push('renamed');
    if (old.startsAt !== item.startsAt || old.minutes !== item.minutes) marks.push('retimed');
    if (old.description !== item.description || old.context !== item.context) {
      marks.push('reworded');
    }
    if (
      LINKS.some(
        (link) => old[link] !== undefined && item[link] !== undefined && old[link] !== item[link],
      )
    ) {
      marks.push('relinked');
    }
    return marks;
  };
  const changed = [...later.values()].map((item) => ({ item, marks: marksOf(item) }));
  const removed = [...earlier.values()].filter(({ id }) => !later.has(id));
  return [
    ...changed.map(({ item, marks }) => ({
      id: item.id,
      marks,
      before: earlier.get(item.id),
      after: item,
    })),
    ...removed.map((item) => ({
      id: item.id,
      marks: ['removed' as const],
      before: item,
      after: undefined,
    })),
  ].filter(({ marks }) => marks.length > 0);
}
