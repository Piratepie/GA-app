import type { Majority } from '@ga-app/shared';
import type { TFunction } from 'i18next';

/** What an option needs to win, in words. */
export function describeMajority(
  { needed, isInclusive, countedOver }: Majority,
  t: TFunction,
): string {
  if (!needed) return t('voting.majority.mostVotes');
  return t(`voting.majority.${isInclusive ? 'atLeast' : 'moreThan'}.${countedOver}`, {
    part: `${needed.numerator}/${needed.denominator}`,
  });
}
