import { type ProposalListDto, ProposalStatus, type ProposalSummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, ListControls, Rows, RowTitle } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { ProposalStatusBadges } from './ProposalBadges';
import { useProposals } from './queries';

export function ProposalsPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data, error } = useProposals(params.get('event') ?? '');
  const event = data?.event;
  const canSubmitNow = data?.canManage || (data?.canSubmit && data.isOpen);

  return (
    <Page>
      <PageHeader
        title={t('proposals.title')}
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
      {data && event && <Overview data={data} event={event} />}
    </Page>
  );
}

function Overview({
  data,
  event,
}: {
  data: ProposalListDto;
  event: NonNullable<ProposalListDto['event']>;
}) {
  const { t } = useTranslation();
  const { proposals, canManage, canSubmit, isOpen } = data;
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
    <div>
      <ListControls>
        <EventSwitcher event={event} />
      </ListControls>
      <div className="space-y-6">
        {canSubmit && !canManage && !isOpen && (
          <Alert variant="info">{t('proposals.closed')}</Alert>
        )}
        {published.length === 0 ? (
          <EmptyState>{t('proposals.empty')}</EmptyState>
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
