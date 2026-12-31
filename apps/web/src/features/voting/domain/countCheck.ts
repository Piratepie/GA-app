import type { VotingResultsDto } from '@ga-app/shared';

/**
 * Whether the votes in every ballot are those of the seats that voted. The two are kept apart, so
 * for a secret vote this is how somebody can check the count without seeing who chose what.
 */
export const addsUp = ({
  castWeight,
  ballots,
}: Pick<VotingResultsDto, 'castWeight'> & {
  ballots: readonly Pick<VotingResultsDto['ballots'][number], 'castWeight'>[];
}): boolean => ballots.every((ballot) => ballot.castWeight === castWeight);
