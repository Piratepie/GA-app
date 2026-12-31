import type { TFunction } from 'i18next';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { RichText } from '@/components/ui/rich-text';
import { rowClass, rowsHead } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { formatFullDay, formatPeriod, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { type ChangedItem, changedItems, type NumberedItem } from './changedItems';
import { itemTimes } from './times';
import type { VersionItem } from './versions';

const COLUMNS =
  'grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 sm:grid-cols-[1.5rem_8.5rem_minmax(0,1fr)]';

/** A whole agenda to read, with what is different from the one before it marked in its place. */
export function ComparedItems({
  before,
  items,
}: {
  before: readonly VersionItem[] | null;
  items: readonly VersionItem[];
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const changes = before ? changedItems(before, items) : [];
  const changeOf = new Map(changes.map((change) => [change.id, change]));
  const removed = changes.filter(({ after }) => !after);
  const times = itemTimes(items);
  const timesBefore = useDescribedTimes(before ?? []);
  const days = times.map(({ startsAt }) => startsAt && formatFullDay(startsAt, config.timezone));

  if (items.length === 0 && removed.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('agenda.history.noItems')}</p>;
  }
  return (
    <div>
      <div
        aria-hidden="true"
        className={cn(rowsHead, COLUMNS, 'min-h-10 items-center py-1 max-sm:hidden')}
      >
        <span className="col-start-2">{t('agenda.times.planned')}</span>
        <span>{t('agenda.times.item')}</span>
      </div>
      <ol className="divide-y divide-border">
        {items.map((item, index) => {
          const { startsAt = null, endsAt = null } = times[index] ?? {};
          const change = changeOf.get(item.id);
          const isNewDay = days[index] && days[index] !== days[index - 1];
          return (
            <Fragment key={item.id}>
              {isNewDay && <li className="-mx-3 px-3 py-2 text-sm font-semibold">{days[index]}</li>}
              <li
                className={cn(
                  rowClass({ isMarked: change !== undefined, canOpen: false }),
                  COLUMNS,
                  'items-baseline py-2.5',
                )}
              >
                <Place number={index + 1} />
                <p className="text-sm text-muted-foreground tabular-nums max-sm:col-start-2">
                  {startsAt
                    ? formatPeriod(startsAt, endsAt, config.timezone)
                    : item.minutes && t('voting.control.minutes', { count: item.minutes })}
                </p>
                <div className="min-w-0 max-sm:col-start-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="min-w-0 font-sans text-base font-semibold wrap-anywhere">
                      {item.title}
                    </h3>
                    {change && <Marks change={change} />}
                  </div>
                  {change?.before && (
                    <Before text={different(change, change.before, timesBefore, t)} />
                  )}
                  <Explanation item={item} />
                </div>
              </li>
            </Fragment>
          );
        })}
        {removed.map((change) => (
          <li
            key={change.id}
            className={cn(COLUMNS, '-mx-3 items-baseline bg-danger-surface px-3 py-2.5')}
          >
            <Place number={change.before?.number ?? 0} />
            <p className="text-sm text-muted-foreground tabular-nums max-sm:col-start-2">
              {timesBefore.get(change.id)}
            </p>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 max-sm:col-start-2">
              <h3 className="min-w-0 font-sans text-base font-semibold wrap-anywhere line-through">
                {change.before?.title}
              </h3>
              <Marks change={change} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const Place = ({ number }: { number: number }) => (
  <span className="text-sm font-semibold text-muted-foreground tabular-nums max-sm:row-span-2">
    {number}
  </span>
);

export function Marks({ change }: { change: ChangedItem }) {
  const { t } = useTranslation();
  return change.marks.map((mark) => (
    <Badge
      key={mark}
      variant={mark === 'added' ? 'success' : mark === 'removed' ? 'destructive' : 'default'}
    >
      {t(`agenda.changes.marks.${mark}`)}
    </Badge>
  ));
}

function Before({ text }: { text: string }) {
  const { t } = useTranslation();
  if (!text) return null;
  return (
    <p className="text-sm text-muted-foreground">{t('agenda.history.before', { value: text })}</p>
  );
}

/** Of the item before the change, only what is not the same any more. */
function different(
  { marks }: ChangedItem,
  item: NumberedItem,
  times: ReadonlyMap<string, string>,
  t: TFunction,
): string {
  return [
    marks.includes('renamed') && item.title,
    marks.includes('moved') && t('agenda.changes.place', { number: item.number }),
    marks.includes('retimed') && (times.get(item.id) ?? t('agenda.withoutTime')),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** When each item is planned, with the day, or how long it takes. */
export function useDescribedTimes(items: readonly VersionItem[]): ReadonlyMap<string, string> {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const times = itemTimes(items);
  return new Map(
    items.flatMap(({ id, minutes }, index) => {
      const { startsAt = null, endsAt = null } = times[index] ?? {};
      if (startsAt) {
        const day = formatWeekday(startsAt, config.timezone);
        return [[id, `${day}, ${formatPeriod(startsAt, endsAt, config.timezone)}`]];
      }
      return minutes ? [[id, t('voting.control.minutes', { count: minutes })]] : [];
    }),
  );
}

/** The words of that moment, which can be different now. */
function Explanation({ item: { title, description, context } }: { item: VersionItem }) {
  const { t } = useTranslation();
  if (!description && !context) return null;
  return (
    <DetailDialog
      title={title}
      label={t('agenda.explanation')}
      accessibleLabel={t('agenda.contextFor', { title })}
      variant="link"
      className="min-h-6 px-0 py-0 sm:pointer-fine:min-h-6"
    >
      {description && <p className="break-words whitespace-pre-wrap">{description}</p>}
      {context && <RichText html={context} />}
    </DetailDialog>
  );
}
