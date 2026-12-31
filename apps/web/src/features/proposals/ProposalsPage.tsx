import {
  type ProposalDeadline,
  ProposalDeadlineType,
  type ProposalListDto,
  ProposalStatus,
  type ProposalSummaryDto,
} from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/dates';
import { ProposalStatusBadges } from './ProposalBadges';
import { useProposals } from './queries';

export function ProposalsPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data, error } = useProposals(params.get('event') ?? '');
  const event = data?.event;
  const canSubmitNow =
    data?.canManage ||
    (data?.canSubmit &&
      data.deadlines.some(
        (entry) => entry.type !== ProposalDeadlineType.AMENDMENT && entry.isOpen,
      ));

  return (
    <Page>
      <PageHeader
        title={t('proposals.title')}
        intro={<EventSwitcher event={event} />}
        actions={
          event &&
          canSubmitNow && (
            <HeaderLink
              to={`/proposals/new?event=${event.id}`}
              icon={Plus}
              label={t('proposals.new')}
              opensEditor
            />
          )
        }
      />
      {!data && <NotLoaded error={error} className="h-64" />}
      {data && !event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {data && event && <Overview data={data} startsOn={event.startsOn} />}
    </Page>
  );
}

function Overview({ data, startsOn }: { data: ProposalListDto; startsOn: string | null }) {
  const { t } = useTranslation();
  const { proposals, canManage } = data;
  const published = proposals.filter((entry) => entry.status === ProposalStatus.PUBLISHED);
  const publishedIds = new Set(published.map((entry) => entry.id));
  const main: ProposalSummaryDto[] = [];
  const amendmentsByParent = new Map<string, ProposalSummaryDto[]>();
  for (const entry of published) {
    // An amendment to something that was withdrawn stands on its own.
    if (!entry.parentId || !publishedIds.has(entry.parentId)) {
      main.push(entry);
      continue;
    }
    const amendments = amendmentsByParent.get(entry.parentId);
    if (amendments) amendments.push(entry);
    else amendmentsByParent.set(entry.parentId, [entry]);
  }
  const groups = [
    {
      title: t('proposals.toCheck'),
      entries: canManage
        ? proposals.filter((entry) => entry.status === ProposalStatus.SUBMITTED)
        : [],
    },
    {
      title: t(canManage ? 'proposals.notPublished' : 'proposals.yours'),
      entries: proposals.filter(
        (entry) =>
          entry.status !== ProposalStatus.PUBLISHED &&
          !(canManage && entry.status === ProposalStatus.SUBMITTED),
      ),
    },
  ];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(15rem,19rem)] xl:gap-8">
      <div className="xl:col-start-2 xl:row-start-1">
        {startsOn ? (
          <Deadlines data={data} startsOn={startsOn} hasPublished={published.length > 0} />
        ) : (
          <Alert variant="info">
            {t(canManage ? 'proposals.noStartManage' : 'proposals.noStart')}
          </Alert>
        )}
      </div>
      <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-start-1 xl:space-y-7">
        {published.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('proposals.empty')}</p>
        ) : (
          <section aria-labelledby="proposals-published" className="space-y-3">
            <h2 id="proposals-published" className="text-lg font-semibold">
              {t('proposals.published')}
            </h2>
            <ProposalRows
              proposals={main.flatMap((entry) => [
                entry,
                ...(amendmentsByParent.get(entry.id) ?? []),
              ])}
            />
          </section>
        )}
        {groups
          .filter((group) => group.entries.length > 0)
          .map((group) => (
            <section key={group.title} className="space-y-3">
              <h2 className="text-lg font-semibold">{group.title}</h2>
              <ProposalRows proposals={group.entries} />
            </section>
          ))}
      </div>
    </div>
  );
}

/** Proposals in columns. An amendment stands below its proposal, a little to the right. */
export function ProposalRows({ proposals }: { proposals: readonly ProposalSummaryDto[] }) {
  const { t } = useTranslation();
  const ids = new Set(proposals.map(({ id }) => id));
  return (
    <Rows
      items={proposals}
      names={[t('columns.proposal'), t('columns.kind'), t('columns.by'), t('columns.status')]}
      columns="lg:grid-cols-[minmax(0,1fr)_8rem_10rem_9rem]"
    >
      {(proposal) => (
        <>
          <div
            className={cn(
              'min-w-0 max-lg:basis-full',
              proposal.parentId && ids.has(proposal.parentId) && 'ps-6',
            )}
          >
            <RowTitle to={`/proposals/${proposal.id}`} headingLevel={3}>
              {proposal.title}
            </RowTitle>
            <Cell>{proposal.reference}</Cell>
          </div>
          <Cell>{t(`proposals.kinds.${proposal.kind}`)}</Cell>
          <Cell>{proposal.proposerName}</Cell>
          <div className="flex flex-wrap gap-1.5">
            <ProposalStatusBadges proposal={proposal} />
          </div>
        </>
      )}
    </Rows>
  );
}

function Deadlines({
  data,
  startsOn,
  hasPublished,
}: {
  data: ProposalListDto;
  startsOn: string;
  hasPublished: boolean;
}) {
  const { t } = useTranslation();
  const { deadlines, canManage, isBoard } = data;
  let next: ProposalDeadline | undefined;
  let latestClosed: ProposalDeadline | undefined;
  for (const entry of deadlines) {
    if (entry.type === ProposalDeadlineType.BOARD && !isBoard && !canManage) continue;
    if (entry.type === ProposalDeadlineType.AMENDMENT && !hasPublished) continue;
    if (entry.isOpen) {
      if (!next || entry.submitBy < next.submitBy) next = entry;
    } else if (!latestClosed || entry.submitBy > latestClosed.submitBy) {
      latestClosed = entry;
    }
  }
  const summary = next ?? latestClosed;

  return (
    <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 xl:block">
      {summary && (
        <dl className="text-sm leading-5">
          <Deadline entry={summary} />
        </dl>
      )}
      <DetailDialog
        label={t('proposals.deadlines.schedule')}
        title={t('proposals.deadlines.title', { date: formatDay(startsOn) })}
        variant="link"
        className="max-w-28 px-0 text-end sm:max-w-none xl:text-start"
      >
        <dl className="text-sm leading-5">
          {deadlines.map((entry) => (
            <Deadline key={entry.type} entry={entry} canManage={canManage} />
          ))}
        </dl>
      </DetailDialog>
    </aside>
  );
}

function Deadline({ entry, canManage }: { entry: ProposalDeadline; canManage?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="py-2">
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
  );
}

/** A calendar day has no time zone, so it must not shift by one. */
const formatDay = (day: string) => formatDate(day, 'UTC');
