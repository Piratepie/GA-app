import type { VotingBallotDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { describeMajority } from '@/lib/describeMajority';
import { ABSTAIN } from '../domain/abstain';

/** What somebody can choose, in the order of the ballot, with abstaining as the last. */
export function useBallotOptions() {
  const { t } = useTranslation();
  return ({ options }: VotingBallotDto) => [
    ...options,
    { id: ABSTAIN, label: t('voting.abstain') },
  ];
}

/** The question of a ballot. */
export function BallotQuestion({
  ballot,
  isSmall = false,
}: {
  ballot: VotingBallotDto;
  isSmall?: boolean;
}) {
  return (
    <span
      className={cn(
        'block font-bold wrap-anywhere whitespace-pre-wrap',
        isSmall ? 'text-lg' : 'text-xl leading-7',
      )}
    >
      {ballot.text}
    </span>
  );
}

export function MajorityHint({ ballot }: { ballot: VotingBallotDto }) {
  const { t } = useTranslation();
  return (
    <p className="mt-1 text-sm text-muted-foreground">{describeMajority(ballot.majority, t)}</p>
  );
}
