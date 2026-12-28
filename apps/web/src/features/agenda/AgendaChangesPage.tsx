import type { AgendaChangeItem, AgendaChangesDto } from '@ga-app/shared';
import { ListOrdered } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDate, formatDateTime, formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAgenda, useAgendaChanges } from './api';
import { compareAgendas, type MarkedItem } from './compareAgendas';
import { plannedTimes } from './times';

/** The previous and the new agenda, for each time that the assembly changed it. */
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
  return (
    <Card className="space-y-4 p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-bold">{t('agenda.changes.adoptedAt', { time })}</h2>
        <p className="break-words whitespace-pre-wrap">{change.reason}</p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Items title={t('agenda.changes.before')} items={before} />
        <Items
          title={t(isLast ? 'agenda.changes.afterNow' : 'agenda.changes.after')}
          items={after}
        />
      </div>
    </Card>
  );
}

function Items({ title, items }: { title: string; items: MarkedItem[] }) {
  const { t } = useTranslation();
  const times = useTimeTexts(items);
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="min-w-0 space-y-2">
      <h3 id={titleId} className="font-semibold">
        {title}
      </h3>
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('agenda.changes.noItems')}</p>
      )}
      <ol className="divide-y divide-border">
        {items.map((item, index) => (
          <li key={item.id} className="flex gap-3 py-2">
            <span className="w-6 shrink-0 text-right tabular-nums">{index + 1}.</span>
            <div className="min-w-0 flex-1">
              <p className="break-words">{item.title}</p>
              {times[index] && <p className="text-sm text-muted-foreground">{times[index]}</p>}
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

/** When each item is planned. The first one of a day also says which day. */
function useTimeTexts(items: readonly AgendaChangeItem[]): (string | null)[] {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  let previousDay = '';
  return plannedTimes(items).map(({ startsAt, endsAt }, index) => {
    const minutes = items[index]?.minutes;
    if (!startsAt) return minutes ? t('voting.control.minutes', { count: minutes }) : null;
    const day = formatDate(startsAt, config.timezone);
    const isNewDay = day !== previousDay;
    previousDay = day;
    return formatPeriod(startsAt, endsAt, config.timezone, isNewDay);
  });
}
