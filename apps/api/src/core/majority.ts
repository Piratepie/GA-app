import type { CountedOver, Majority } from '@ga-app/shared';

const COUNTED_OVER: Record<CountedOver, string> = {
  VOTES_FOR_OPTIONS: 'the votes for an option, without abstentions',
  VOTES_CAST: 'all votes cast, with abstentions',
  ALL_VOTES: 'all votes, also of those who did not vote',
};

/** What an option needs, for the documents that the server makes. */
export function describeMajority({ needed, isInclusive, countedOver }: Majority): string {
  if (!needed) return 'the most votes';
  const part = `${needed.numerator}/${needed.denominator}`;
  return `${isInclusive ? 'at least' : 'more than'} ${part} of ${COUNTED_OVER[countedOver]}`;
}
