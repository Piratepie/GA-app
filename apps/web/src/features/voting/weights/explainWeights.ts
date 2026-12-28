import type { Fraction } from '@ga-app/shared';
import type { TFunction } from 'i18next';

/** The rule for the voting weights in words. */
export function explainWeights({ numerator, denominator }: Fraction, t: TFunction): string {
  if (numerator === denominator) return t('voting.weights.explanation.equal');
  if (numerator === 0) return t('voting.weights.explanation.bySections');
  return t('voting.weights.explanation.both', { share: `${numerator}/${denominator}` });
}
