import {
  type DecisionDto,
  DecisionKindSchema,
  DecisionSource,
  ProposalOutcome,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Columns } from '@/components/layout/Columns';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Section } from '@/components/layout/Section';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { SelectField, SwitchField, toOptions } from '@/components/ui/fields';
import { BallotResult } from '@/features/voting';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { OutcomeBadges, useResultText } from './DecisionBadges';
import { useDecision, useDeleteDecision, useUpdateRegisterVote } from './queries';

const LINK =
  'inline-flex min-h-11 sm:pointer-fine:min-h-9 items-center text-sm font-semibold break-words text-esn-cyan-text underline-offset-4 hover:underline';

export function DecisionPage() {
  const { id = '' } = useParams();
  const { data: decision, error } = useDecision(id);
  if (decision) return <Decision key={decision.id} decision={decision} />;
  return <PageNotLoaded error={error} />;
}

function Decision({ decision }: { decision: DecisionDto }) {
  const { t } = useTranslation();
  const getResultText = useResultText();
  const { ballot, pastVotes, amendments, canManage } = decision;
  const resultText =
    ballot && decision.isWithoutQuorum
      ? null
      : ballot?.isTie
        ? t(ballot.isApproval ? 'voting.results.tieOnApproval' : 'voting.results.tie')
        : getResultText(decision);
  const hasAdoptedAmendment = amendments.some(({ outcome }) => outcome === ProposalOutcome.ADOPTED);
  const facts = [
    decision.reference,
    t(`decisions.kinds.${decision.kind}`),
    decision.assembly,
    decision.decidedOn && formatDate(decision.decidedOn, 'UTC'),
  ].filter(Boolean);
  const ballotTitle = [decision.reference, decision.title].filter(Boolean).join(': ').slice(0, 200);

  return (
    <Page as="article">
      <PageHeader
        title={decision.title}
        back={{ to: '/decisions', label: t('decisions.back') }}
        intro={facts.join(' · ')}
        badges={<OutcomeBadges decision={decision} />}
        actions={
          canManage && decision.source === DecisionSource.PAST && <PastActions id={decision.id} />
        }
      />
      <Columns
        aside={
          <>
            <Links decision={decision} />
            {canManage && decision.source === DecisionSource.VOTE && (
              <VoteSettings decision={decision} />
            )}
          </>
        }
      >
        {resultText && (
          <p className="text-lg leading-relaxed font-semibold wrap-anywhere">{resultText}</p>
        )}

        {decision.text && (
          <Section title={t('decisions.text')}>
            {hasAdoptedAmendment && <Alert variant="info">{t('decisions.wasAmended')}</Alert>}
            <p className="max-w-[70ch] text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">
              {decision.text}
            </p>
          </Section>
        )}
        {decision.previousText && (
          <Section title={t('decisions.previousText')}>
            <p className="max-w-[70ch] text-base leading-relaxed wrap-anywhere whitespace-pre-wrap text-muted-foreground">
              {decision.previousText}
            </p>
          </Section>
        )}
        {amendments.length > 0 && (
          <Section title={t('proposals.amendments')}>
            <ul>
              {amendments.map((amendment) => (
                <li key={amendment.id}>
                  <Link to={`/decisions/${amendment.id}`} className={LINK}>
                    {amendment.title} ({t(`proposals.outcomes.${amendment.outcome}`)})
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {ballot && (
          <Section title={t('decisions.vote')}>
            {ballot.text !== decision.title && ballot.text !== ballotTitle && (
              <p className="break-words whitespace-pre-wrap">{ballot.text}</p>
            )}
            <BallotResult
              ballot={ballot}
              isWithoutQuorum={decision.isWithoutQuorum}
              showSummary={false}
            />
          </Section>
        )}
        {pastVotes && (
          <Section title={t('decisions.vote')}>
            <PastVotes votes={pastVotes} />
          </Section>
        )}
      </Columns>
    </Page>
  );
}

/** Where the decision comes from: the vote, the proposal, or a document elsewhere. */
function Links({ decision }: { decision: DecisionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const vote = !config.hideVoting && decision.votingSession;
  const proposal = !config.hideProposals && decision.proposalId;
  if (!vote && !proposal && !decision.sourceUrl) return null;
  return (
    <ul>
      {vote && (
        <li>
          <Link to={`/voting/${vote.id}`} className={LINK}>
            {t('agenda.toVote', { name: vote.name })}
          </Link>
        </li>
      )}
      {proposal && (
        <li>
          <Link to={`/proposals/${proposal}`} className={LINK}>
            {t('decisions.toProposal')}
          </Link>
        </li>
      )}
      {decision.sourceUrl && (
        <li>
          <a href={decision.sourceUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
            {t('decisions.toSource')}
          </a>
        </li>
      )}
    </ul>
  );
}

/** The numbers of a vote from before this app. */
function PastVotes({ votes }: { votes: NonNullable<DecisionDto['pastVotes']> }) {
  const { t } = useTranslation();
  return (
    <dl className="grid text-sm sm:grid-cols-3">
      {(['inFavour', 'against', 'abstentions'] as const).map((key) => (
        <div
          key={key}
          className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 sm:block"
        >
          <dt className="min-w-0 wrap-anywhere text-muted-foreground">
            {t(`decisions.votes.${key}`)}
          </dt>
          <dd className="min-w-0 text-xl font-bold wrap-anywhere tabular-nums sm:mt-1">
            {votes[key]?.toLocaleString() ?? '-'}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PastActions({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteDecision(id);
  const [asking, setAsking] = useState(false);
  return (
    <>
      <ActionBar
        label={t('decisions.actions')}
        more={[{ label: t('common.delete'), onSelect: () => setAsking(true), isDestructive: true }]}
      >
        <EditButton to={`/decisions/${id}/edit`} />
      </ActionBar>
      {asking && (
        <DeleteDialog
          title={t('decisions.deleteTitle')}
          description={t('decisions.deleteText')}
          onDelete={async () => {
            await remove.mutateAsync();
            navigate('/decisions', { replace: true });
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}

/** For a vote without a proposal nobody has said yet what it was about. */
function VoteSettings({ decision }: { decision: DecisionDto }) {
  const { t } = useTranslation();
  const update = useUpdateRegisterVote(decision.id);
  const { kind, isIncluded } = decision;
  return (
    <Section title={t('decisions.manage.title')}>
      <SelectField
        id="decision-kind"
        label={t('decisions.kind')}
        value={kind}
        disabled={update.isPending}
        options={toOptions(DecisionKindSchema.options, (option) => t(`decisions.kinds.${option}`))}
        onChange={(next) => update.mutate({ kind: next, isIncluded })}
      />
      <SwitchField
        id="decision-included"
        label={t('decisions.manage.include')}
        hint={t('decisions.manage.includeHint')}
        checked={isIncluded}
        disabled={update.isPending}
        onCheckedChange={(checked) => update.mutate({ kind, isIncluded: checked })}
      />
      <ErrorAlert error={update.error} />
    </Section>
  );
}
