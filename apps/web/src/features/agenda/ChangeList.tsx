import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { Marks, useDescribedTimes } from './ComparedItems';
import { type ChangedItem, changedItems, type NumberedItem } from './changedItems';
import type { VersionItem } from './versions';

/** Only the items that differ, one line each: what happened to it, how it was and how it is. */
export function ChangeList({
  before,
  items,
}: {
  before: readonly VersionItem[];
  items: readonly VersionItem[];
}) {
  const { t } = useTranslation();
  const timesBefore = useDescribedTimes(before);
  const timesAfter = useDescribedTimes(items);
  const changes = changedItems(before, items);
  if (changes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">{t('agenda.history.count', { count: 0 })}</p>
    );
  }
  return (
    <Rows
      items={changes}
      names={(['item', 'change', 'before', 'after'] as const).map((name) =>
        t(`agenda.changes.columns.${name}`),
      )}
      columns="lg:grid-cols-[minmax(0,1.3fr)_7rem_minmax(0,1fr)_minmax(0,1fr)]"
    >
      {(change) => (
        <>
          <RowTitle headingLevel={3}>{change.after?.title ?? change.before?.title ?? ''}</RowTitle>
          <div className="flex flex-wrap gap-1.5">
            <Marks change={change} />
          </div>
          <Side
            label={t('agenda.changes.columns.before')}
            text={different(change, change.before, timesBefore, t)}
          />
          <Side
            label={t('agenda.changes.columns.after')}
            text={different(change, change.after, timesAfter, t)}
          />
        </>
      )}
    </Rows>
  );
}

/** A phone does not show the name of the column. */
function Side({ label, text }: { label: string; text: string }) {
  return (
    <Cell>
      {text && (
        <p className="wrap-anywhere">
          <span className="lg:sr-only">{label}: </span>
          {text}
        </p>
      )}
    </Cell>
  );
}

/** Of one version of an item, only what is not the same in the other. */
function different(
  { marks }: ChangedItem,
  item: NumberedItem | undefined,
  times: ReadonlyMap<string, string>,
  t: TFunction,
): string {
  if (!item) return '';
  const isWhole = marks.includes('added') || marks.includes('removed');
  const isRetimed = marks.includes('retimed');
  return [
    marks.includes('renamed') && item.title,
    (isWhole || marks.includes('moved')) && t('agenda.changes.place', { number: item.number }),
    (isWhole || isRetimed) && (times.get(item.id) ?? (isRetimed && t('agenda.withoutTime'))),
    marks.includes('reworded') && item.description,
  ]
    .filter(Boolean)
    .join(' · ');
}
