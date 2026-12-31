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
  if (!ballot.winnerOptionId)
    return <Badge variant="secondary">{t(tieOrNoMajority(ballot))}</Badge>;
  const decision = approvalOutcome(ballot);
  const winner = ballot.options.find(({ optionId }) => optionId === ballot.winnerOptionId);
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Badge variant={decision === ProposalOutcome.REJECTED ? 'destructive' : 'secondary'}>
        {decision
          ? t(`proposals.outcomes.${decision}`)
          : t('voting.results.winner', { name: winner?.label })}
      </Badge>
      {decision !== ProposalOutcome.REJECTED && (
        <Trophy className="size-5 shrink-0 stroke-[1.5] text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  );
}

/** The votes of a ballot as a ring, in the colours of the rows beside it. */
export function BallotDonut({
  ballot,
  rows,
  isRaw,
}: {
  ballot: BallotResultDto;
  rows: readonly ResultRow[];
  isRaw: boolean;
}) {
  const { needed } = ballot.majority;
  return (
    <Donut
      className="mx-auto w-28"
      parts={rows
        .filter((row) => row.percent !== null)
        .map((row) => ({ ...row, value: row.weight }))}
      // The majority says nothing about a share of all votes.
      mark={isRaw ? null : needed && needed.numerator / needed.denominator}
    />
  );
}
