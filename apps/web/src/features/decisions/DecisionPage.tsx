import { type DecisionDto, DecisionKindSchema } from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { BallotResult } from '@/features/voting';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDecision, useDeleteDecision, useUpdateRegisterVote } from './api';
import { DecisionBadges, useResultText } from './DecisionBadges';
import { WhenAndWhere } from './DecisionsPage';

const LINK =
  'inline-flex min-h-11 items-center text-sm font-semibold break-words text-esn-cyan-text underline-offset-4 hover:underline';

export function DecisionPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data: decision, error } = useDecision(id);
  if (decision) return <Decision key={decision.id} decision={decision} />;
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  return <Skeleton className="h-96 w-full" />;
}

function Decision({ decision }: { decision: DecisionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const resultText = useResultText()(decision);
  const { ballot, pastVotes, votingSession, proposalId, amendments, canManage } = decision;
  const hasAdoptedAmendment = amendments.some(({ outcome }) => outcome === 'ADOPTED');

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <BackLink to="/decisions">{t('decisions.back')}</BackLink>
        <DecisionBadges decision={decision} />
        <h1 className="text-2xl font-bold tracking-tight break-words">{decision.title}</h1>
        <WhenAndWhere decision={decision} />
        {resultText && <p className="font-medium break-words">{resultText}</p>}
      </header>

      {decision.text && (
        <Section title={t('decisions.text')}>
          {hasAdoptedAmendment && <Alert variant="info">{t('decisions.wasAmended')}</Alert>}
          <p className="text-base break-words whitespace-pre-wrap">{decision.text}</p>
        </Section>
      )}
      {decision.previousText && (
        <Section title={t('decisions.previousText')}>
          <p className="text-base break-words whitespace-pre-wrap">{decision.previousText}</p>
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
          <BallotResult ballot={ballot} isWithoutQuorum={decision.isWithoutQuorum} />
        </Section>
      )}
      {pastVotes && (
        <Section title={t('decisions.vote')}>
          <Card className="p-5">
            <dl className="grid grid-cols-3 gap-3 text-sm">
              {(['inFavour', 'against', 'abstentions'] as const).map((key) => (
                <div key={key}>
                  <dt className="text-muted-foreground">{t(`decisions.votes.${key}`)}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {pastVotes[key]?.toLocaleString() ?? '-'}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </Section>
      )}

      <div className="flex flex-col items-start">
        {votingSession && !config.hideVoting && (
          <Link to={`/voting/${votingSession.id}`} className={LINK}>
            {t('agenda.toVote', { name: votingSession.name })}
          </Link>
        )}
        {proposalId && !config.hideProposals && (
          <Link to={`/proposals/${proposalId}`} className={LINK}>
            {t('decisions.toProposal')}
          </Link>
        )}
        {decision.sourceUrl && (
          <a href={decision.sourceUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
            {t('decisions.toSource')}
          </a>
        )}
      </div>
      {canManage && decision.source === 'PAST' && <PastActions id={decision.id} />}
      {canManage && decision.source === 'VOTE' && <VoteSettings decision={decision} />}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function PastActions({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteDecision(id);
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-wrap gap-2 border-t border-border pt-4">
      <Link to={`/decisions/${id}/edit`} className={buttonVariants()}>
        {t('common.edit')}
      </Link>
      <Button variant="outline" onClick={() => setAsking(true)}>
        {t('common.delete')}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t('decisions.deleteTitle')}
        description={t('decisions.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={async () => {
          await remove.mutateAsync();
          navigate('/decisions', { replace: true });
        }}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}

/** For a vote without a proposal nobody has said yet what it was about. */
function VoteSettings({ decision }: { decision: DecisionDto }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const update = useUpdateRegisterVote(decision.id);
  const { kind, isIncluded } = decision;
  return (
    <Card className="space-y-4 border-2 border-primary p-5">
      <h2 className="text-lg font-semibold">{t('decisions.manage.title')}</h2>
      <div className="max-w-xs">
        <Field id="decision-kind" label={t('decisions.kind')}>
          <Select
            id="decision-kind"
            value={kind}
            disabled={update.isPending}
            onChange={(event) =>
              update.mutate({ kind: DecisionKindSchema.parse(event.target.value), isIncluded })
            }
          >
            {DecisionKindSchema.options.map((option) => (
              <option key={option} value={option}>
                {t(`decisions.kinds.${option}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex min-h-11 items-center gap-3">
        <Switch
          id="decision-included"
          checked={isIncluded}
          disabled={update.isPending}
          onCheckedChange={(checked) => update.mutate({ kind, isIncluded: checked })}
        />
        <Label htmlFor="decision-included">{t('decisions.manage.include')}</Label>
      </div>
      <p className="text-sm text-muted-foreground">{t('decisions.manage.includeHint')}</p>
      {update.error && <Alert variant="error">{errorMessage(update.error)}</Alert>}
    </Card>
  );
}
