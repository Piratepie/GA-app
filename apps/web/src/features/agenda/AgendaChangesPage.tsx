import type { AgendaChangesDto } from '@ga-app/shared';
import { ListOrdered } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Disclosure, DisclosureList } from '@/components/ui/disclosure';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDate, formatDateTime, formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAgenda, useAgendaChanges } from './api';
import { compareAgendas, type MarkedItem } from './compareAgendas';
import { itemTimes } from './times';

/** What is different, and both agendas, for each time that the assembly changed the agenda. */
export function AgendaChangesPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? '';
  // Also keeps the page current, because this one listens to the server.
  const agenda = useAgenda(eventId);
  const { data, error } = useAgendaChanges(eventId);
  if (!data) return <PageNotLoaded error={error} />;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={t('agenda.changes.title')}
        back={{ to: `/agenda?event=${eventId}`, label: t('agenda.title') }}
        intro={agenda.data?.event?.name}
      />
      {data.changes.length === 0 && (
        <EmptyState icon={ListOrdered}>{t('agenda.changes.empty')}</EmptyState>
      )}
      {data.changes.map((change, index) => (
        <Change key={change.id} change={change} isLast={index === 0} />
      ))}
    </div>
  );
}

function Change({
  change,
  isLast,
}: {
  change: AgendaChangesDto['changes'][number];
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { before, after } = compareAgendas(change.before, change.after);
  const time = formatDateTime(change.adoptedAt, config.timezone);
  const isMarked = ({ item }: Row) => item.marks.length > 0;
  const different = [
    ...withTimes(before, config.timezone, true).filter(isMarked),
    ...withTimes(after, config.timezone, true).filter(isMarked),
  ];
  return (
    <Card className="space-y-4 p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-bold">{t('agenda.changes.adoptedAt', { time })}</h2>
        <p className="break-words whitespace-pre-wrap">{change.reason}</p>
      </div>
      <Items
        title={t('agenda.changes.different')}
        rows={different}
        empty={t('agenda.changes.same')}
      />
      <DisclosureList>
        <Disclosure title={t('agenda.changes.compare')}>
          <div className="grid gap-6 md:grid-cols-2">
            <Items
              title={t('agenda.changes.before')}
              rows={withTimes(before, config.timezone)}
              empty={t('agenda.changes.noItems')}
              isNumbered
            />
            <Items
              title={t(isLast ? 'agenda.changes.afterNow' : 'agenda.changes.after')}
              rows={withTimes(after, config.timezone)}
              empty={t('agenda.changes.noItems')}
              isNumbered
            />
          </div>
        </Disclosure>
      </DisclosureList>
    </Card>
  );
}

function Items({
  title,
  rows,
  empty,
  isNumbered = false,
}: {
  title: string;
  rows: Row[];
  /** What to say when there are no rows. */
  empty: string;
  isNumbered?: boolean;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="min-w-0 space-y-2">
      <h3 id={titleId} className="font-semibold">
        {title}
      </h3>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
      <ol className="divide-y divide-border">
        {rows.map(({ item, time }, index) => (
          <li key={item.id} className="flex gap-3 py-2">
            {isNumbered && (
              <span className="w-6 shrink-0 text-right tabular-nums">{index + 1}.</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="break-words">{item.title}</p>
              {(time || item.minutes) && (
                <p className="text-sm text-muted-foreground">
                  {time ?? t('voting.control.minutes', { count: item.minutes ?? 0 })}
                </p>
              )}
              {item.marks.length > 0 && (
                <p className="mt-1 flex flex-wrap gap-1">
                  {item.marks.map((mark) => (
                    <Badge key={mark} variant={mark === 'removed' ? 'secondary' : 'success'}>
                      {t(`agenda.changes.marks.${mark}`)}
                    </Badge>
                  ))}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

type Row = ReturnType<typeof withTimes>[number];

/** Adds when each item is planned, with the day for the first item of it or for all of them. */
function withTimes(items: readonly MarkedItem[], timeZone: string, isDayAlwaysShown = false) {
  const times = itemTimes(items);
  let previousDay = '';
  return items.map((item, index) => {
    const { startsAt = null, endsAt = null } = times[index] ?? {};
    if (!startsAt) return { item, time: null };
    const day = formatDate(startsAt, timeZone);
    const withDay = isDayAlwaysShown || day !== previousDay;
    previousDay = day;
    return { item, time: formatPeriod(startsAt, endsAt, timeZone, withDay) };
  });
}
