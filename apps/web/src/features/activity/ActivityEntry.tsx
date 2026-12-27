import type { ActivityChange, ActivityEntryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/dates';
import { fieldName, isTimestamp } from './format';

const MAX_LISTED = 20;

export function ActivityEntry({ entry }: { entry: ActivityEntryDto }) {
  const { t } = useTranslation();
  const { details } = entry;
  const people = details?.people.map((person) => person.name) ?? [];
  const changes = details?.changes ?? [];
  const actor =
    entry.actorKind === 'SYSTEM'
      ? t('activity.theApp')
      : (entry.actor?.name ?? t('activity.nameRemoved'));

  return (
    <article className="space-y-1.5">
      <h2 className="text-sm font-semibold break-words text-foreground">
        {t(`activity.actions.${entry.action}`, {
          defaultValue: entry.action,
          count: details?.count ?? 0,
        })}
        {details?.label && <span className="font-normal">: {details.label}</span>}
      </h2>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span className="break-words text-foreground">{actor}</span>
        {(entry.actorKind === 'ADMIN' || entry.actorKind === 'ROLE') && (
          <Badge variant={entry.actorKind === 'ADMIN' ? 'default' : 'secondary'}>
            {t(`activity.kinds.${entry.actorKind}`)}
          </Badge>
        )}
        <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
        <span>{t('activity.number', { number: entry.seq })}</span>
      </div>
      {people.length > 0 && (
        <p className="text-sm break-words text-muted-foreground">
          {t('activity.about', { people: shortList(people, t) })}
        </p>
      )}
      {!details && (
        <p className="text-sm text-muted-foreground italic">{t('activity.detailsRemoved')}</p>
      )}
      {changes.length > 0 && (
        <details className="text-sm">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 font-medium text-primary">
            {t('activity.changes', { count: changes.length })}
          </summary>
          <dl className="mt-1 space-y-2 border-l-2 border-border pl-3">
            {changes.map((change) => (
              <div key={change.field}>
                <dt className="font-medium break-words text-foreground">
                  {fieldName(change.field)}
                </dt>
                <dd className="break-words text-muted-foreground">
                  <Change change={change} />
                </dd>
              </div>
            ))}
          </dl>
        </details>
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
