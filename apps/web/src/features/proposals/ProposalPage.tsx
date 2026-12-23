import type { ProposalDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { FollowButton } from '@/components/notifications/FollowButton';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EntryList } from '@/components/ui/entry-list';
import { Skeleton } from '@/components/ui/skeleton';
import { LinkedDates } from '@/features/calendar';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { titleOf, useProposal, useWithdrawProposal } from './api';
import { DecisionPanel } from './DecisionPanel';
import { ProposalBadges } from './ProposalBadges';
import { ProposalRow } from './ProposalsPage';
import { ReviewPanel } from './ReviewPanel';
import { TextComparison } from './TextComparison';

export function ProposalPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data: proposal, error } = useProposal(id);
  if (!proposal) {
    return error ? (
      <Alert variant="error">{errorMessage(error)}</Alert>
    ) : (
      <Skeleton className="h-96 w-full" />
    );
  }
  return <Proposal key={proposal.id} proposal={proposal} />;
}

function Proposal({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { parent, amendments, status } = proposal;
  const isAmendment = proposal.parentId !== null;
  const vote = !config.hideVoting && proposal.votingSession?.name ? proposal.votingSession : null;

  return (
    <article className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-3">
        <Link
          to={`/proposals?event=${proposal.event.id}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-esn-cyan-text hover:underline"
        >
          {t('proposals.back', { event: proposal.event.name })}
        </Link>
        <ProposalBadges proposal={proposal} />
        <h1 className="text-2xl font-bold tracking-tight break-words">{proposal.title}</h1>
        <p className="text-sm text-muted-foreground">
          {t('proposals.submittedBy', {
            name: proposal.proposerName,
            person: proposal.submittedBy.name,
            date: formatDateTime(proposal.submittedAt, config.timezone),
          })}
        </p>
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
        {status === 'PUBLISHED' && <FollowButton type="proposal" id={proposal.id} />}
      </header>

      {status === 'SUBMITTED' && !proposal.canManage && (
        <Alert variant="info">{t('proposals.waiting')}</Alert>
      )}
      {proposal.reviewNote && (
        <Alert
          variant={status === 'RETURNED' ? 'warning' : 'info'}
          title={t(status === 'RETURNED' ? 'proposals.toChange' : 'proposals.remark')}
        >
          <p className="whitespace-pre-wrap">{proposal.reviewNote}</p>
        </Alert>
      )}

      {proposal.canManage && status === 'SUBMITTED' && <ReviewPanel proposal={proposal} />}
      {proposal.canManage && status === 'PUBLISHED' && <DecisionPanel proposal={proposal} />}

      <TextComparison
        current={proposal.currentText}
        proposed={proposal.proposedText}
        isAmendment={isAmendment}
      />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('proposals.rationale')}</h2>
        <p className="text-base break-words whitespace-pre-wrap">{proposal.rationale}</p>
      </section>
      <Card className="space-y-1 p-4 text-sm">
        <p>
          <span className="font-semibold">{t('proposals.neededMajority')}</span>{' '}
          {t(`voting.majority.${proposal.majority}`)}
        </p>
        <p>
          <span className="font-semibold">{t('proposals.neededQuorum')}</span>{' '}
          {t(`voting.quorum.rules.${proposal.quorumRule}`)}
        </p>
        {vote && (
          <Link
            to={`/voting/${vote.id}`}
            className="inline-flex min-h-11 items-center font-semibold text-esn-cyan-text hover:underline"
          >
            {t('agenda.toVote', { name: vote.name })}
          </Link>
        )}
      </Card>

      <LinkedDates type="PROPOSAL" id={proposal.id} name={proposal.title} />

      {!isAmendment && (amendments.length > 0 || proposal.canAmend) && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t('proposals.amendments')}</h2>
          {amendments.length > 0 && (
            <p className="text-sm text-muted-foreground">{t('proposals.amendmentsFirst')}</p>
          )}
          <EntryList>
            {amendments.map((amendment) => (
              <li key={amendment.id}>
                <ProposalRow proposal={amendment} />
              </li>
            ))}
          </EntryList>
          {proposal.canAmend && (
            <Link
              to={`/proposals/new?amends=${proposal.id}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('proposals.amend')}
            </Link>
          )}
        </section>
      )}
      <OwnActions proposal={proposal} />
    </article>
  );
}

function OwnActions({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const withdraw = useWithdrawProposal(proposal.id);
  const [asking, setAsking] = useState(false);
  const canWithdraw =
    (proposal.isOwn || proposal.canManage) && proposal.status !== 'WITHDRAWN' && !proposal.outcome;
  if (!proposal.canEdit && !canWithdraw) return null;
  return (
    <div className="flex flex-wrap gap-2 border-t border-border pt-4">
      {proposal.canEdit && (
        <Link to={`/proposals/${proposal.id}/edit`} className={buttonVariants()}>
          {t('common.edit')}
        </Link>
      )}
      {canWithdraw && (
        <Button variant="outline" onClick={() => setAsking(true)}>
          {t('proposals.withdraw')}
        </Button>
      )}
      <ConfirmDialog
        open={asking}
        title={t('proposals.withdrawTitle')}
        description={t('proposals.withdrawText')}
        confirmLabel={t('proposals.withdraw')}
        destructive
        onConfirm={() => withdraw.mutateAsync(undefined)}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}
