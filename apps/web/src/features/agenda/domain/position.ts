import type { AgendaDto } from '@ga-app/shared';

interface ProgrammePosition {
  current?: AgendaDto['items'][number];
  next?: AgendaDto['items'][number];
  number: number;
}

/** A break has no current item, so it resumes at the first unfinished item. */
export function programmePosition({
  items,
  currentItemId,
}: Pick<AgendaDto, 'items' | 'currentItemId'>): ProgrammePosition {
  const index = items.findIndex(({ id }) => id === currentItemId);
  return {
    current: items[index],
    next: items.find(({ isDone }, position) => position > index && !isDone),
    number: index + 1,
  };
}
