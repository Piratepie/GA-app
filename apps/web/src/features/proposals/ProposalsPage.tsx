import type { ProposalDeadline, ProposalListDto, ProposalSummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useProposals } from './api';
import { ProposalStatusBadges } from './ProposalBadges';

export function ProposalsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [params, setParams] = useSearchParams();
  const { data, error, isLoading } = useProposals(params.get('event') ?? '');
  const event = data?.event;
  const canSubmitNow =
    data?.canManage ||
    (data?.canSubmit && data.deadlines.some((entry) => entry.type !== 'AMENDMENT' && entry.isOpen));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('proposals.title')}
        </h1>
        {event && canSubmitNow && (
          <Link to={`/proposals/new?event=${event.id}`} className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('proposals.new')}
          </Link>
        )}
      </div>
      {event && events.length > 1 && (
        <div className="max-w-sm">
          <Field id="proposals-event" label={t('agenda.event')}>
            <Select
              id="proposals-event"
              value={event.id}
              onChange={(change) => setParams({ event: change.target.value }, { replace: true })}
            >
              {events.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {isLoading && <Skeleton className="h-64 w-full" />}
      {!data && error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && !event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {data && event && <Overview data={data} startsOn={event.startsOn} />}
    </div>
  );
}

function Overview({ data, startsOn }: { data: ProposalListDto; startsOn: string | null }) {
  const { t } = useTranslation();
  const { proposals, canManage } = data;
  const published = proposals.filter((entry) => entry.status === 'PUBLISHED');
  const publishedIds = new Set(published.map((entry) => entry.id));
  const groups = [
    {
      title: t('proposals.toCheck'),
      entries: canManage ? proposals.filter((entry) => entry.status === 'SUBMITTED') : [],
    },
    {
      title: t(canManage ? 'proposals.notPublished' : 'proposals.yours'),
      entries: proposals.filter(
        (entry) => entry.status !== 'PUBLISHED' && !(canManage && entry.status === 'SUBMITTED'),
      ),
    },
  ];

  return (
    <>
      {startsOn ? (
        <Deadlines deadlines={data.deadlines} startsOn={startsOn} canManage={canManage} />
      ) : (
        <Alert variant="info">
          {t(canManage ? 'proposals.noStartManage' : 'proposals.noStart')}
        </Alert>
      )}
      {groups
        .filter((group) => group.entries.length > 0)
        .map((group) => (
          <section key={group.title} className="space-y-3">
            <h2 className="text-lg font-semibold">{group.title}</h2>
            <EntryList>
              {group.entries.map((entry) => (
                <li key={entry.id}>
                  <ProposalRow proposal={entry} />
                </li>
              ))}
            </EntryList>
          </section>
        ))}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('proposals.published')}</h2>
        {published.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('proposals.empty')}</p>
        )}
        <EntryList>
          {published
            // An amendment to something that was withdrawn stands on its own.
            .filter((entry) => !entry.parentId || !publishedIds.has(entry.parentId))
            .map((entry) => (
              <li key={entry.id}>
                <ProposalRow proposal={entry} />
                <ul className="ml-4 sm:ml-8">
                  {published
                    .filter((amendment) => amendment.parentId === entry.id)
                    .map((amendment) => (
                      <li key={amendment.id} className="border-t border-border">
                        <ProposalRow proposal={amendment} headingLevel={4} />
                      </li>
                    ))}
                </ul>
              </li>
            ))}
        </EntryList>
      </section>
    </>
  );
}

export function ProposalRow({
  proposal,
  headingLevel = 3,
}: {
  proposal: ProposalSummaryDto;
  headingLevel?: 3 | 4;
}) {
  const { t } = useTranslation();
  return (
    <EntryRow
      title={proposal.title}
      to={`/proposals/${proposal.id}`}
      headingLevel={headingLevel}
      badges={<ProposalStatusBadges proposal={proposal} />}
      facts={[
        proposal.reference,
        t(`proposals.kinds.${proposal.kind}`),
        t('proposals.by', { name: proposal.proposerName }),
      ]}
    />
  );
}

function Deadlines({
  deadlines,
  startsOn,
  canManage,
}: {
  deadlines: ProposalDeadline[];
  startsOn: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold">
        {t('proposals.deadlines.title', { date: formatDay(startsOn) })}
      </h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        {deadlines.map((entry) => (
          <div key={entry.type}>
            <dt className="text-muted-foreground">{t(`proposals.deadlines.${entry.type}`)}</dt>
            <dd className="font-semibold">
              {t(entry.isOpen ? 'proposals.deadlines.until' : 'proposals.deadlines.closed', {
                date: formatDay(entry.submitBy),
              })}
            </dd>
            {canManage && (
              <dd className="text-muted-foreground">
                {t('proposals.deadlines.publishBy', { date: formatDay(entry.publishBy) })}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** A calendar day has no time zone, so it must not shift by one. */
const formatDay = (day: string) => formatDate(day, 'UTC');
