import { ActivityActorKind, type ActivityChange, type ActivityEntryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { formatDateTime } from '@/lib/dates';
import { fieldName, isTimestamp } from './domain/format';

const MAX_LISTED = 20;

export function ActivityEntry({ entry }: { entry: ActivityEntryDto }) {
  const { t } = useTranslation();
  const { details } = entry;
  const people = details?.people.map((person) => person.name) ?? [];
  const changes = details?.changes ?? [];
  const actor =
    entry.actorKind === ActivityActorKind.SYSTEM
      ? t('activity.theApp')
      : (entry.actor?.name ?? t('activity.nameRemoved'));

  return (
    <article className="grid gap-y-1.5 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,3fr)] sm:gap-x-5 [&>*:not(header)]:sm:col-start-2">
      <header className="grid gap-1 sm:col-span-2 sm:grid-cols-subgrid">
        <h2 className="font-sans text-base font-bold wrap-anywhere sm:col-start-2">
          {t(`activity.actions.${entry.action}`, {
            defaultValue: entry.action,
            count: details?.count ?? 0,
          })}
          {details?.label && <span className="font-normal">: {details.label}</span>}
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground sm:col-start-2 sm:row-start-2">
          <span className="break-words">{actor}</span>
          {(entry.actorKind === ActivityActorKind.ADMIN ||
            entry.actorKind === ActivityActorKind.ROLE) && (
            <Badge>{t(`activity.kinds.${entry.actorKind}`)}</Badge>
          )}
        </div>
        <div className="flex flex-wrap gap-x-3 text-sm text-muted-foreground tabular-nums sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:flex-col sm:gap-y-0.5">
          <time dateTime={entry.at} className="font-medium text-foreground">
            {formatDateTime(entry.at)}
          </time>
          <span>{t('activity.number', { number: entry.seq })}</span>
        </div>
      </header>
      {people.length > 0 && (
        <p className="text-sm break-words text-muted-foreground">
          {t('activity.about', { people: shortList(people, t) })}
        </p>
      )}
      {!details && (
        <p className="text-sm text-muted-foreground italic">{t('activity.detailsRemoved')}</p>
      )}
      {changes.length > 0 && (
        <DetailDialog
          title={t('activity.changes', { count: changes.length })}
          variant="link"
          className="w-fit px-0"
        >
          <dl className="text-sm">
            {changes.map((change) => (
              <div key={change.field} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <dt className="font-medium break-words text-foreground">
                  {fieldName(change.field)}
                </dt>
                <dd className="break-words text-muted-foreground">
                  <Change change={change} />
                </dd>
              </div>
            ))}
          </dl>
        </DetailDialog>
      )}
    </article>
  );
}

function Change({ change }: { change: ActivityChange }) {
  const { t } = useTranslation();
  if (change.added && change.removed) {
    if (change.added.length + change.removed.length === 0) return t('activity.newOrder');
    return (
      <>
        {change.added.length > 0 && (
          <p>{t('activity.added', { items: shortList(change.added, t) })}</p>
        )}
        {change.removed.length > 0 && (
          <p>{t('activity.removed', { items: shortList(change.removed, t) })}</p>
        )}
      </>
    );
  }
  if (change.from === undefined && change.to === undefined) return t('activity.textChanged');
  return (
    <>
      <p>{t('activity.before', { value: show(change.from, t) })}</p>
      <p>{t('activity.after', { value: show(change.to, t) })}</p>
    </>
  );
}

type Translate = ReturnType<typeof useTranslation>['t'];

function show(value: ActivityChange['from'], t: Translate): string {
  if (value === null || value === undefined || value === '') return t('activity.empty');
  if (typeof value === 'boolean') return t(value ? 'activity.yes' : 'activity.no');
  return isTimestamp(value) ? formatDateTime(value) : String(value);
}

function shortList(items: readonly string[], t: Translate): string {
  const shown = items.slice(0, MAX_LISTED).join('; ');
  const rest = items.length - MAX_LISTED;
  return rest > 0 ? t('activity.andMore', { items: shown, count: rest }) : shown;
}
