import type { AgendaChangesDto, PublishedAgendaItem } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { agendaVersions } from './versions';

const agenda = (...titles: string[]): PublishedAgendaItem[] =>
  titles.map((title) => ({
    id: title,
    title,
    startsAt: null,
    minutes: null,
    description: '',
    context: '',
  }));
const history: AgendaChangesDto = {
  now: agenda('Opening', 'Budget', 'Travel'),
  publications: [
    { id: 'final', stage: 'FINAL', publishedAt: '2027-01-04', items: agenda('Opening', 'Budget') },
    { id: 'first', stage: 'PROVISIONAL', publishedAt: '2027-01-02', items: agenda('Opening') },
  ],
  changes: [],
  edits: [
    {
      id: 'travel',
      editedAt: '2027-01-05',
      editor: 'Ada',
      items: agenda('Opening', 'Budget', 'Travel'),
    },
    { id: 'budget', editedAt: '2027-01-03', editor: 'Ada', items: agenda('Opening', 'Budget') },
  ],
};

describe('agendaVersions', () => {
  it('lists every step, each next to what it changed', () => {
    expect(
      agendaVersions(history).map(({ id, numOfChanges, before }) => [
        id,
        numOfChanges,
        before?.length ?? null,
      ]),
    ).toEqual([
      ['now', 1, 2],
      ['travel', 1, 2],
      // Compared with what people got before, and not with the last edit
      ['final', 1, 1],
      ['budget', 1, 1],
      ['first', 0, null],
    ]);
  });

  it('offers to restore only what is different from the agenda of now', () => {
    const restorable = agendaVersions(history).filter(({ canRestore }) => canRestore);
    expect(restorable.map(({ id }) => id)).toEqual(['final', 'budget', 'first']);
  });

  it('starts with the last edit while nothing was sent out', () => {
    const [first] = agendaVersions({ ...history, publications: [] });
    expect(first?.id).toBe('travel');
  });
});
