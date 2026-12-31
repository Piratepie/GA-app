import { type ProposalDto, ProposalStatus } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Columns } from '@/components/layout/Columns';
import { EditorLink } from '@/components/layout/editor-route';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Section } from '@/components/layout/Section';
import { FollowButton } from '@/components/notifications/FollowButton';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { LinkedDates } from '@/features/calendar';
import { formatDateTime } from '@/lib/dates';
import { describeMajority } from '@/lib/describeMajority';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { DecisionPanel } from './DecisionPanel';
import { titleOf } from './domain/proposal';
import { ProposalStatusBadges } from './ProposalBadges';
import { ProposalRows } from './ProposalsPage';
import { ProposalText } from './ProposalText';
import { useProposal, useWithdrawProposal } from './queries';
import { ReviewPanel } from './ReviewPanel';

export function ProposalPage() {
  const { id = '' } = useParams();
  const { data: proposal, error } = useProposal(id);
  if (!proposal) return <PageNotLoaded error={error} />;
  return <Proposal key={proposal.id} proposal={proposal} />;
}

function Proposal({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { parent, amendments, status } = proposal;
  const isAmendment = proposal.parentId !== null;
  const canWithdraw =
    (proposal.isOwn || proposal.canManage) &&
    status !== ProposalStatus.WITHDRAWN &&
    !proposal.outcome;
  const canAct = proposal.canEdit || proposal.canAmend || canWithdraw;
  const vote = !config.hideVoting && proposal.votingSession?.name ? proposal.votingSession : null;

  return (
    <Page as="article">
      <PageHeader
        title={proposal.title}
        back={{
          to: `/proposals?event=${proposal.event.id}`,
          label: t('proposals.back', { event: proposal.event.name }),
        }}
        intro={[
          proposal.reference,
          t(`proposals.kinds.${proposal.kind}`),
          t('proposals.submittedBy', {
            name: proposal.proposerName,
            person: proposal.submittedBy.name,
            date: formatDateTime(proposal.submittedAt, config.timezone),
          }),
        ]
          .filter(Boolean)
          .join(' · ')}
        badges={
          status === ProposalStatus.PUBLISHED && !proposal.outcome ? (
            <Badge variant="outline">{t('proposals.status.PUBLISHED')}</Badge>
          ) : (
            <ProposalStatusBadges proposal={proposal} />
          )
        }
        actions={
          (canAct || status === ProposalStatus.PUBLISHED) && (
            <>
              {canAct && <ProposalActions proposal={proposal} canWithdraw={canWithdraw} />}
              {status === ProposalStatus.PUBLISHED && (
                <FollowButton type="proposal" id={proposal.id} />
              )}
            </>
          )
        }
      >
        {parent && (
          <p className="text-sm">
            {t('proposals.amends')}{' '}
            <Link
              to={`/proposals/${parent.id}`}
              className="font-semibold text-esn-cyan-text underline underline-offset-4"
            >
              {titleOf(parent)}
            </Link>
          </p>
        )}
        {status === ProposalStatus.SUBMITTED && !proposal.canManage && (
          <p className="text-sm text-muted-foreground">{t('proposals.waiting')}</p>
        )}
      </PageHeader>

      {proposal.reviewNote && (
        <Alert
          variant={status === ProposalStatus.RETURNED ? 'warning' : 'info'}
          title={t(status === ProposalStatus.RETURNED ? 'proposals.toChange' : 'proposals.remark')}
        >
          <p className="whitespace-pre-wrap">{proposal.reviewNote}</p>
        </Alert>
      )}

      <Columns
        aside={
          <>
            <dl className="space-y-3 text-sm">
              <div className="space-y-0.5">
                <dt className="text-muted-foreground">{t('proposals.neededMajority')}</dt>
                <dd className="font-semibold">{proposal.majority.name}</dd>
                <dd>{describeMajority(proposal.majority, t)}</dd>
              </div>
              <div className="space-y-0.5">
                <dt className="text-muted-foreground">{t('proposals.neededQuorum')}</dt>
                <dd className="font-semibold">{t(`voting.quorum.rules.${proposal.quorumRule}`)}</dd>
              </div>
            </dl>
            {vote && (
              <Link
                to={`/voting/${vote.id}`}
                className="inline-flex min-h-11 items-center text-sm font-semibold wrap-anywhere text-esn-cyan-text underline-offset-4 hover:underline sm:pointer-fine:min-h-9"
              >
                {t('agenda.toVote', { name: vote.name })}
              </Link>
            )}
            <LinkedDates type="PROPOSAL" id={proposal.id} name={proposal.title} />
          </>
        }
      >
        <ProposalText proposal={proposal} />
        {!isAmendment && amendments.length > 0 && (
          <Section title={t('proposals.amendments')}>
            <p className="text-sm text-muted-foreground">{t('proposals.amendmentsFirst')}</p>
            <ProposalRows proposals={amendments} />
          </Section>
        )}
        {proposal.canManage && status === ProposalStatus.SUBMITTED && (
          <ReviewPanel proposal={proposal} />
        )}
        {proposal.canManage && status === ProposalStatus.PUBLISHED && (
          <DecisionPanel proposal={proposal} />
        )}
      </Columns>
    </Page>
  );
}

function ProposalActions({
  proposal,
  canWithdraw,
}: {
  proposal: ProposalDto;
  canWithdraw: boolean;
}) {
  const { t } = useTranslation();
  const withdraw = useWithdrawProposal(proposal.id);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ActionBar
        label={t('proposals.title')}
        more={[
          canWithdraw && {
            label: t('proposals.withdraw'),
            onSelect: () => setAsking(true),
            isDestructive: true,
          },
        ]}
      >
        {proposal.canEdit && <EditButton to={`/proposals/${proposal.id}/edit`} />}
        {proposal.canAmend && (
          <EditorLink
            to={`/proposals/new?amends=${proposal.id}`}
            className={buttonVariants({ variant: proposal.canEdit ? 'outline' : 'default' })}
          >
            {t('proposals.amend')}
          </EditorLink>
        )}
      </ActionBar>
      <ConfirmDialog
        open={asking}
        title={t('proposals.withdrawTitle')}
        description={t('proposals.withdrawText')}
        confirmLabel={t('proposals.withdraw')}
        destructive
        onConfirm={() => withdraw.mutateAsync(undefined)}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
