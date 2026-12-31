import { type BallotResultDto, lacksQuorum, type VotingResultsDto } from '@ga-app/shared';
import { ChartColumn, Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PagePart } from '@/components/layout/PagePart';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { SwitchField } from '@/components/ui/fields';
import { Figures } from '@/components/ui/figures';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { type ResultRow, resultRows } from '../domain/resultRows';
import { MajorityHint } from './BallotOption';
import { BallotDonut, OutcomeBadge } from './BallotOutcome';
import { QuorumNotice } from './QuorumNotice';

function ResultRowView({ row }: { row: ResultRow }) {
  const { t } = useTranslation();
  return (
    <tr className={cn(row.percent === null && 'text-muted-foreground')}>
      <th scope="row" className="text-start font-normal">
        <span className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'size-5 shrink-0 rounded-sm',
              row.color,
              // An open square is not in the ring.
              row.percent === null ? 'border-2 border-border' : 'bg-current',
            )}
          />
          <span className="min-w-0 wrap-anywhere">{row.label}</span>
        </span>
      </th>
      <td className="text-end text-sm text-muted-foreground tabular-nums">
        {t('voting.weight', { count: row.weight })}
      </td>
      <td className="text-end">
        {row.percent === null ? (
          <span className="pe-2">–</span>
        ) : (
          <Badge variant="medium" className="w-16 justify-end tabular-nums">
            {row.percent}%
          </Badge>
        )}
      </td>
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
  isRaw = false,
}: {
  ballot: BallotResultDto;
  isWithoutQuorum?: boolean;
  /** A decision detail already shows the title and outcome. Keep quorum warnings regardless. */
  showSummary?: boolean;
  /** Every percentage of all votes, also of those who abstained or did not vote. */
  isRaw?: boolean;
}) {
  const { t } = useTranslation();
  const isPublic = ballot.options.some((option) => option.voters);

  const outcome = (showSummary || isWithoutQuorum) && (
    <OutcomeBadge ballot={ballot} isWithoutQuorum={isWithoutQuorum} />
  );
  const rows = resultRows(
    ballot,
    { abstained: t('voting.results.abstentions'), absent: t('voting.results.absent') },
    isRaw,
  );

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        {showSummary && (
          <h3 className="text-lg leading-7 font-medium wrap-anywhere whitespace-pre-wrap">
            {ballot.text}
          </h3>
        )}
        <MajorityHint majority={ballot.majority} />
      </div>
      <div className="grid items-center gap-x-10 gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <table
          aria-label={ballot.text}
          className="w-full border-collapse sm:ms-3 sm:w-[calc(100%-0.75rem)] [&_:is(td,th)]:py-1.5 [&_td]:ps-4"
        >
          <thead className="sr-only">
            <tr>
              <th scope="col" className="text-start">
                {t('voting.results.option')}
              </th>
              <th scope="col" className="text-end">
                {t('voting.results.votes')}
              </th>
              <th scope="col" className="text-end">
                {t('voting.results.share')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ResultRowView key={row.id} row={row} />
            ))}
          </tbody>
        </table>
        {ballot.castWeight > 0 && <BallotDonut ballot={ballot} rows={rows} isRaw={isRaw} />}
      </div>
      {outcome && <div className="flex justify-end">{outcome}</div>}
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
  const { attendance, castWeight, totalSessionWeight } = results;
  const [isRaw, setIsRaw] = useState(false);
  return (
    <PagePart isLined icon={ChartColumn} title={t('voting.results.title')}>
      {results.quorum && <QuorumNotice quorum={results.quorum} />}
      {results.ballots.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-sm">
            <span className="text-muted-foreground">{t('voting.results.participation')}: </span>
            <b className="tabular-nums">
              {totalSessionWeight === 0
                ? 0
                : Math.round((castWeight * 10_000) / totalSessionWeight) / 100}
              %
            </b>{' '}
            <span className="text-muted-foreground tabular-nums">
              ({t('voting.results.castOf', { count: castWeight, total: totalSessionWeight })})
            </span>
          </p>
          <SwitchField
            id="raw-results"
            label={t('voting.results.raw')}
            checked={isRaw}
            onCheckedChange={setIsRaw}
          />
        </div>
      )}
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
      <div className="divide-y divide-border empty:hidden">
        {results.ballots.map((ballot) => (
          <div key={ballot.ballotId} className="py-6 first:pt-0">
            <BallotResult
              ballot={ballot}
              isWithoutQuorum={lacksQuorum(results.quorum)}
              isRaw={isRaw}
            />
          </div>
        ))}
      </div>
      <div className="text-center">
        <a
          href={apiUrl(`/voting-sessions/${results.sessionId}/results/export`)}
          className={buttonVariants({ variant: 'outline' })}
          download
        >
          {t('voting.results.export')}
          <Download className="size-4" aria-hidden="true" />
        </a>
      </div>
    </PagePart>
  );
}
