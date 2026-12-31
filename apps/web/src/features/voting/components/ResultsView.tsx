import { type BallotResultDto, lacksQuorum, type VotingResultsDto } from '@ga-app/shared';
import { CheckCircle2, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { Figures } from '@/components/ui/figures';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { describeMajority } from '@/lib/describeMajority';
import { type ResultRow, resultRows } from '../domain/resultRows';
import { BallotDonut, OutcomeBadge } from './BallotOutcome';
import { QuorumNotice } from './QuorumNotice';

function ResultRowView({ row, isWinner }: { row: ResultRow; isWinner: boolean }) {
  return (
    <tr className={cn(isWinner ? 'font-bold' : row.percent === null && 'text-muted-foreground')}>
      <th scope="row" className={cn('text-start', !isWinner && 'font-normal')}>
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0 rounded-full',
              row.color,
              // An open circle is not in the ring.
              row.percent === null ? 'border-2 border-border' : 'bg-current',
            )}
          />
          <span className="min-w-0 wrap-anywhere">{row.label}</span>
          {isWinner && <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />}
        </span>
      </th>
      <td className="text-end tabular-nums">{row.weight.toLocaleString()}</td>
      <td className="text-end tabular-nums">{row.percent === null ? '–' : `${row.percent}%`}</td>
    </tr>
  );
}

function VoterList({ title, voters }: { title: string; voters: string[] }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1">
      <h3 className="font-semibold wrap-anywhere text-foreground">
        {title} ({voters.length})
      </h3>
      {voters.length > 0 ? (
        <ul className="list-disc space-y-1 ps-5 wrap-anywhere text-muted-foreground">
          {voters.map((voter, index) => (
            <li key={`${voter}-${index}`}>{voter}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t('common.none')}</p>
      )}
    </div>
  );
}

export function BallotResult({
  ballot,
  isWithoutQuorum = false,
  showSummary = true,
}: {
  ballot: BallotResultDto;
  isWithoutQuorum?: boolean;
  /** A decision detail already shows the title and outcome. Keep quorum warnings regardless. */
  showSummary?: boolean;
}) {
  const { t } = useTranslation();
  const isPublic = ballot.options.some((option) => option.voters);

  const winnerId = isWithoutQuorum ? null : ballot.winnerOptionId;

  const outcome = (showSummary || isWithoutQuorum) && (
    <OutcomeBadge ballot={ballot} isWithoutQuorum={isWithoutQuorum} />
  );
  const rows = resultRows(ballot, {
    abstained: t('voting.results.abstentions'),
    absent: t('voting.results.absent'),
  });
  const { needed } = ballot.majority;

  return (
    <div className="space-y-4">
      {(showSummary || outcome) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {showSummary && (
            <h3 className="min-w-0 text-lg font-semibold break-words whitespace-pre-wrap text-foreground">
              {ballot.text}
            </h3>
          )}
          {outcome}
        </div>
      )}
      <div className="grid items-center gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <table
          aria-label={ballot.text}
          className="w-full text-sm [&_:is(td,th)]:py-2 [&_:is(td,th)]:ps-3 [&_:is(td,th):first-child]:ps-0"
        >
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="text-start font-normal">
                {t('voting.results.option')}
              </th>
              <th scope="col" className="text-end font-normal">
                {t('voting.results.votes')}
              </th>
              <th scope="col" className="text-end font-normal">
                {t('voting.results.share')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ResultRowView key={row.id} row={row} isWinner={row.id === winnerId} />
            ))}
          </tbody>
          <tfoot>
            <tr className="text-muted-foreground">
              <th scope="row" className="text-start font-normal">
                {t('voting.results.cast')}
              </th>
              <td className="text-end tabular-nums">{ballot.castWeight.toLocaleString()}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <BallotDonut ballot={ballot} rows={rows} winnerId={winnerId} />
      </div>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        {needed && (
          <span aria-hidden="true" className="mt-0.5 h-3.5 w-0.5 shrink-0 bg-foreground" />
        )}
        <span>
          {ballot.majority.name}. {describeMajority(ballot.majority, t)}
        </span>
      </p>

      {isPublic && (
        <DetailDialog title={t('voting.results.whoVoted')}>
          <div className="space-y-4 text-sm">
            {ballot.options.map((option) => (
              <VoterList key={option.optionId} title={option.label} voters={option.voters ?? []} />
            ))}
            <VoterList title={t('voting.abstain')} voters={ballot.abstainVoters ?? []} />
          </div>
        </DetailDialog>
      )}
    </div>
  );
}

export function ResultsView({ results }: { results: VotingResultsDto }) {
  const { t } = useTranslation();
  const { attendance } = results;
  return (
    <section aria-labelledby="results-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="results-heading" className="text-lg font-semibold text-foreground">
          {t('voting.results.title')}
        </h2>
        <a
          href={apiUrl(`/voting-sessions/${results.sessionId}/results/export`)}
          className={buttonVariants({ variant: 'outline' })}
          download
        >
          <Download className="size-4" aria-hidden="true" />
          {t('voting.results.export')}
        </a>
      </div>
      {results.quorum && <QuorumNotice quorum={results.quorum} />}
      {attendance && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Figures
            figures={[
              [t('voting.rollCall.present'), attendance.present.length],
              [t('voting.rollCall.absent'), attendance.absent.length],
            ]}
          />
          <DetailDialog title={t('voting.rollCall.attendanceList')}>
            <div className="space-y-4 text-sm">
              <VoterList title={t('voting.rollCall.present')} voters={attendance.present} />
              <VoterList title={t('voting.rollCall.absent')} voters={attendance.absent} />
            </div>
          </DetailDialog>
        </div>
      )}
      <div className="space-y-4 empty:hidden">
        {results.ballots.map((ballot) => (
          <Card key={ballot.ballotId}>
            <BallotResult ballot={ballot} isWithoutQuorum={lacksQuorum(results.quorum)} />
          </Card>
        ))}
      </div>
    </section>
  );
}
