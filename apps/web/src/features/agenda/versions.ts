import type { AgendaChangeItem, AgendaChangesDto, PublishedAgendaItem } from '@ga-app/shared';
import { changedItems } from './changedItems';

export type VersionItem = AgendaChangeItem & Partial<PublishedAgendaItem>;

export interface AgendaVersion {
  id: string;
  /** NOW is the agenda of this moment, next to what was sent out last. */
  kind: 'NOW' | 'PROVISIONAL' | 'FINAL' | 'ADOPTED' | 'EDITED';
  time: string | null;
  editor: string | null;
  /** What the assembly decided. */
  reason: string | null;
  /** Null for the first version, which has nothing to compare with. */
  before: readonly VersionItem[] | null;
  items: readonly VersionItem[];
  numOfChanges: number;
  /** It has the whole agenda in it, and that is not the one of now. */
  canRestore: boolean;
}

type Entry = Omit<AgendaVersion, 'before' | 'numOfChanges' | 'canRestore'> & {
  time: string;
  before?: readonly VersionItem[];
};

/** Everything that happened to the agenda as one list, the last one first. */
export function agendaVersions({
  publications,
  changes,
  edits,
  now,
}: AgendaChangesDto): AgendaVersion[] {
  const nobody = { editor: null, reason: null };
  const entries: Entry[] = [
    ...publications.map(({ id, stage, publishedAt, items }) => ({
      ...nobody,
      id,
      kind: stage,
      time: publishedAt,
      items,
    })),
    ...edits.map(({ id, editedAt, editor, items }) => ({
      ...nobody,
      id,
      kind: 'EDITED' as const,
      time: editedAt,
      editor,
      items,
    })),
    ...changes.map(({ id, adoptedAt, reason, before, after }) => ({
      ...nobody,
      id,
      kind: 'ADOPTED' as const,
      time: adoptedAt,
      reason,
      before,
      items: after,
    })),
  ].sort((a, b) => b.time.localeCompare(a.time));

  const versions = entries.map((entry, index): AgendaVersion => {
    const isSent = entry.kind === 'PROVISIONAL' || entry.kind === 'FINAL';
    // What was sent out is compared with what people got before that, and an edit with the last step.
    const previous = entries
      .slice(index + 1)
      .find(({ kind }) => (isSent ? kind !== 'EDITED' : true) && kind !== 'ADOPTED');
    const before = entry.before ?? previous?.items ?? null;
    return {
      ...entry,
      before,
      numOfChanges: before ? changedItems(before, entry.items).length : 0,
      canRestore: entry.kind !== 'ADOPTED' && changedItems(entry.items, now).length > 0,
    };
  });
  const [lastSent] = publications;
  if (!lastSent) return versions;
  return [
    {
      ...nobody,
      id: 'now',
      kind: 'NOW',
      time: null,
      before: lastSent.items,
      items: now,
      numOfChanges: changedItems(lastSent.items, now).length,
      canRestore: false,
    },
    ...versions,
  ];
}
