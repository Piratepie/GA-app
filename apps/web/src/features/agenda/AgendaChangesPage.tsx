import type { AgendaChangesDto } from '@ga-app/shared';
import { Fragment, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/badge';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { RichText } from '@/components/ui/rich-text';
import { formatDate, formatDateTime, formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { compareAgendas, type MarkedItem } from './compareAgendas';
import { useAgenda, useAgendaChanges } from './queries';
import { itemTimes } from './times';

type Change = AgendaChangesDto['changes'][number];
type Publication = AgendaChangesDto['publications'][number];

/** The agendas that the team published, and those before and after each change of the assembly. */
export function AgendaChangesPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? '';
  // Also keeps the page current, because this one listens to the server.
  const agenda = useAgenda(eventId);
  const { data, error } = useAgendaChanges(eventId);

  const { publications = [], changes = [] } = data ?? {};
  const last = publications[0];
  const versions = [
    ...changes.map((change, index) => ({
      id: change.id,
      time: change.adoptedAt,
      card: <ChangeCard change={change} isLast={index === 0} />,
    })),
    ...publications.map((publication, index) => ({
      id: publication.id,
      time: publication.publishedAt,
      card: <PublicationCard publication={publication} previous={publications[index + 1]} />,
    })),
  ].sort((a, b) => b.time.localeCompare(a.time));

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={t('agenda.changes.title')}
        back={{ to: `/agenda?event=${eventId}`, label: t('agenda.title') }}
        intro={agenda.data?.event?.name}
      />
      {!data && <NotLoaded error={error} />}
      {data && versions.length === 0 && <EmptyState>{t('agenda.changes.empty')}</EmptyState>}
      {data && last && <ChangedSince publication={last} now={data.now} />}
      {versions.map(({ id, card }) => (
        <Fragment key={id}>{card}</Fragment>
      ))}
    </div>
  );
}

/** What changed after the team published the agenda, also without a vote. Nothing when it is the same. */
function ChangedSince({
  publication,
  now,
}: {
  publication: Publication;
  now: AgendaChangesDto['now'];
}) {
  const { t } = useTranslation();
  const { before, after } = compareAgendas(publication.items, now);
  if (![...before, ...after].some((item) => item.marks.length > 0)) return null;
  return (
    <Section
      title={t(`agenda.changes.since.${publication.stage}`)}
      actions={<Compare before={publication.items} after={now} isLast />}
    >
      <Different before={publication.items} after={now} />
    </Section>
  );
}

function PublicationCard({
  publication: { stage, publishedAt, items },
  previous,
}: {
  publication: Publication;
  previous: Publication | undefined;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const time = formatDateTime(publishedAt, config.timezone);
  const rows = withTimes(
    items.map((item) => ({ ...item, marks: [] })),
    config.timezone,
  );
  return (
    <Section
      title={t(`agenda.changes.published.${stage}`, { time })}
      actions={
        <DetailDialog title={t('agenda.changes.asPublished')}>
          <Items
            title={t(`agenda.publications.stages.${stage}`)}
            rows={rows}
            empty={t('agenda.changes.noItems')}
            isNumbered
          />
        </DetailDialog>
      }
    >
      {previous && <Different before={previous.items} after={items} />}
    </Section>
  );
}

function ChangeCard({ change, isLast }: { change: Change; isLast: boolean }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const time = formatDateTime(change.adoptedAt, config.timezone);
  return (
    <Section
      title={t('agenda.changes.adoptedAt', { time })}
      actions={<Compare before={change.before} after={change.after} isLast={isLast} />}
    >
      <p className="break-words whitespace-pre-wrap">{change.reason}</p>
      <Different before={change.before} after={change.after} />
    </Section>
  );
}

interface Agendas {
  before: Parameters<typeof compareAgendas>[0];
  after: Parameters<typeof compareAgendas>[1];
}

/** A short list with only the items that differ. */
function Different({ before, after }: Agendas) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const marked = compareAgendas(before, after);
  const isMarked = ({ item }: Row) => item.marks.length > 0;
  const rows = [
    ...withTimes(marked.before, config.timezone, true).filter(isMarked),
    ...withTimes(marked.after, config.timezone, true).filter(isMarked),
  ];
  return (
    <Items title={t('agenda.changes.different')} rows={rows} empty={t('agenda.changes.same')} />
  );
}

/** Opens both agendas, beside each other. */
function Compare({ before, after, isLast }: Agendas & { isLast: boolean }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const marked = compareAgendas(before, after);
  return (
    <DetailDialog title={t('agenda.changes.compare')}>
      <div className="grid gap-6 md:grid-cols-2">
        <Items
          title={t('agenda.changes.before')}
          rows={withTimes(marked.before, config.timezone)}
          empty={t('agenda.changes.noItems')}
          isNumbered
        />
        <Items
          title={t(isLast ? 'agenda.changes.afterNow' : 'agenda.changes.after')}
          rows={withTimes(marked.after, config.timezone)}
          empty={t('agenda.changes.noItems')}
          isNumbered
        />
      </div>
    </DetailDialog>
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
      <h3 id={titleId} className="font-sans text-sm font-semibold text-muted-foreground">
        {title}
      </h3>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
      <ol>
        {rows.map(({ item, time }, index) => (
          <li key={item.id} className="flex gap-3 py-2">
            {isNumbered && (
              <span className="w-6 shrink-0 text-right tabular-nums">{index + 1}.</span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="min-w-0 font-semibold wrap-anywhere">{item.title}</p>
                {item.marks.map((mark) => (
                  <Badge key={mark} variant={mark === 'removed' ? 'secondary' : 'success'}>
                    {t(`agenda.changes.marks.${mark}`)}
                  </Badge>
                ))}
              </div>
              {(time || item.minutes) && (
                <p className="text-sm text-muted-foreground">
                  {time ?? t('voting.control.minutes', { count: item.minutes ?? 0 })}
                </p>
              )}
              {isNumbered && item.description && (
                <p className="mt-1 break-words whitespace-pre-wrap">{item.description}</p>
              )}
              {isNumbered && item.context && <RichText html={item.context} className="mt-1" />}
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
