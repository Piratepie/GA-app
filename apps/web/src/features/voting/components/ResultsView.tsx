import {
  approvalOutcome,
  type BallotResultDto,
  lacksQuorum,
  type VotingResultsDto,
} from '@ga-app/shared';
import { CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { describeMajority } from '@/lib/describeMajority';
import { QuorumNotice } from './QuorumNotice';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold text-foreground tabular-nums">
        {value.toLocaleString()}
      </dd>
    </div>
  );
}

function VoterList({ title, voters }: { title: string; voters: string[] }) {
  return (
    <div>
      <p className="font-semibold text-foreground">
        {title} ({voters.length})
      </p>
      <p className="text-muted-foreground">{voters.join(', ') || '-'}</p>
    </div>
  );
}

function tieOrNoMajority({ isTie, isApproval }: BallotResultDto): string {
  if (!isTie) return 'voting.results.noMajority';
  return isApproval ? 'voting.results.tieOnApproval' : 'voting.results.tie';
}

export function BallotResult({
  ballot,
  isWithoutQuorum = false,
}: {
  ballot: BallotResultDto;
  isWithoutQuorum?: boolean;
}) {
  const { t } = useTranslation();
  const isPublic = ballot.options.some((option) => option.voters);

  const winnerId = isWithoutQuorum ? null : ballot.winnerOptionId;

  let outcome: ReactNode;
  if (isWithoutQuorum) {
    outcome = <Badge variant="destructive">{t('voting.quorum.notMet')}</Badge>;
  } else if (winnerId) {
    const decision = approvalOutcome(ballot);
    const winner = ballot.options.find((option) => option.optionId === winnerId);
    outcome = (
      <Badge variant={decision === 'REJECTED' ? 'destructive' : 'success'}>
        {decision
          ? t(`proposals.outcomes.${decision}`)
          : t('voting.results.winner', { name: winner?.label })}
      </Badge>
    );
  } else {
    outcome = <Badge variant="outline">{t(tieOrNoMajority(ballot))}</Badge>;
  }

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 text-base font-semibold break-words whitespace-pre-wrap text-foreground">
          {ballot.text}
        </h3>
        {outcome}
      </div>
      <p className="text-xs text-muted-foreground">
        {ballot.majority.name}. {describeMajority(ballot.majority, t)}
      </p>

      <ul className="space-y-3">
        {ballot.options.map((option) => {
          const isWinner = option.optionId === winnerId;
          return (
            <li key={option.optionId}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={cn('min-w-0 break-words', isWinner && 'font-semibold')}>
                  {option.label}
                  {isWinner && (
                    <CheckCircle2 className="ml-1 inline h-4 w-4 text-success" aria-hidden="true" />
                  )}
                </span>
                <span className="shrink-0 tabular-nums">
                  <strong>{option.weight.toLocaleString()}</strong> ({option.validPercent}%)
                </span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-track" aria-hidden="true">
                <div
                  className={cn('h-full', isWinner ? 'bg-success' : 'bg-primary')}
                  style={{ width: `${Math.min(option.validPercent, 100)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t('voting.results.valid')} value={ballot.validWeight} />
        <Stat label={t('voting.results.abstentions')} value={ballot.abstainWeight} />
        <Stat label={t('voting.results.cast')} value={ballot.castWeight} />
        <Stat label={t('voting.results.absent')} value={ballot.absentWeight} />
      </dl>

      {isPublic && (
        <details className="rounded-lg border border-border px-4 py-2 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">
            {t('voting.results.whoVoted')}
          </summary>
          <div className="space-y-3 py-2">
            {ballot.options.map((option) => (
              <VoterList key={option.optionId} title={option.label} voters={option.voters ?? []} />
            ))}
            <VoterList title={t('voting.abstain')} voters={ballot.abstainVoters ?? []} />
          </div>
        </details>
      )}
    </Card>
  );
}

export function ResultsView({ results }: { results: VotingResultsDto }) {
  const { t } = useTranslation();
  const { attendance } = results;
  return (
    <section aria-labelledby="results-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="results-heading" className="text-lg font-semibold text-foreground">
          {t('voting.results.title')}
        </h2>
        <a
          href={apiUrl(`/voting-sessions/${results.sessionId}/results/export`)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-esn-cyan-text underline-offset-4 hover:underline"
          download
        >
          {t('voting.results.export')}
        </a>
      </div>
      {results.quorum && <QuorumNotice quorum={results.quorum} />}
      {attendance && (
        <Card className="space-y-3 p-5 text-sm">
          <VoterList title={t('voting.rollCall.present')} voters={attendance.present} />
          <VoterList title={t('voting.rollCall.absent')} voters={attendance.absent} />
        </Card>
      )}
      {results.ballots.map((ballot) => (
        <BallotResult
          key={ballot.ballotId}
          ballot={ballot}
          isWithoutQuorum={lacksQuorum(results.quorum)}
        />
      ))}
    </section>
  );
}
