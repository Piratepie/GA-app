import type { Majority, VotingBallotDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { InfoTip } from '@/components/ui/info-tip';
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

/** Ballots below each other, as on paper. */
export const ballotList = 'space-y-8';

/** The question of a ballot. */
export function BallotQuestion({ ballot }: { ballot: VotingBallotDto }) {
  return (
    <span className="block text-lg leading-7 font-medium wrap-anywhere whitespace-pre-wrap">
      {ballot.text}
    </span>
  );
}

/** The name of the majority. What it means opens when somebody presses it. */
export function MajorityHint({ majority }: { majority: Majority }) {
  const { t } = useTranslation();
  return <InfoTip label={majority.name}>{describeMajority(majority, t)}</InfoTip>;
}
