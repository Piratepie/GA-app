import { approvalOutcome, type BallotResultDto, ProposalOutcome } from '@ga-app/shared';
import { Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Donut } from '@/components/ui/donut';
import type { ResultRow } from '../domain/resultRows';

function tieOrNoMajority({ isTie, isApproval, options }: BallotResultDto): string {
  if (options.every(({ weight }) => weight === 0)) return 'voting.results.noVotes';
  if (!isTie) return 'voting.results.noMajority';
  return isApproval ? 'voting.results.tieOnApproval' : 'voting.results.tie';
}

/** What a ballot decided, in one or two words. */
export function OutcomeBadge({
  ballot,
  isWithoutQuorum,
}: {
  ballot: BallotResultDto;
  isWithoutQuorum: boolean;
}) {
  const { t } = useTranslation();
  if (isWithoutQuorum) return <Badge variant="destructive">{t('voting.quorum.notMet')}</Badge>;
  if (!ballot.winnerOptionId) return <Badge variant="outline">{t(tieOrNoMajority(ballot))}</Badge>;
  const decision = approvalOutcome(ballot);
  const winner = ballot.options.find(({ optionId }) => optionId === ballot.winnerOptionId);
  return (
    <Badge variant={decision === ProposalOutcome.REJECTED ? 'destructive' : 'success'}>
      {decision !== ProposalOutcome.REJECTED && <Trophy className="size-4" aria-hidden="true" />}
      {decision
        ? t(`proposals.outcomes.${decision}`)
        : t('voting.results.winner', { name: winner?.label })}
    </Badge>
  );
}

/** The votes of a ballot as a ring, with the winner in the middle, or else who came closest. */
export function BallotDonut({
  ballot,
  rows,
  winnerId,
  isSmall = false,
}: {
  ballot: BallotResultDto;
  rows: readonly ResultRow[];
  winnerId: string | null;
  /** In a list, where the name of the winner stands beside it. */
  isSmall?: boolean;
}) {
  const { needed } = ballot.majority;
  const leading =
    rows.find((row) => row.id === winnerId) ??
    rows.slice(0, ballot.options.length).reduce((a, b) => (b.weight > a.weight ? b : a));
  return (
    <Donut
      className={isSmall ? 'w-11 shrink-0' : 'mx-auto w-40'}
      parts={rows
        .filter((row) => row.percent !== null)
        .map((row) => ({ ...row, value: row.weight }))}
      mark={needed && needed.numerator / needed.denominator}
    >
      {!isSmall && (
        <>
          <span className="text-3xl font-bold">{leading.percent}%</span>
          <span className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
            {leading.label}
          </span>
        </>
      )}
    </Donut>
  );
}
