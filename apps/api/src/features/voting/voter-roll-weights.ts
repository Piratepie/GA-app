import { badRequest } from '../../core/errors.js';

/** Percentages count up to four decimals, such as 3.0357%. */
const UNITS_PER_PERCENT = 10_000;
/** How far a total may be from 100%, because the percentages in a file are often rounded. */
const ROUNDING = 1;

interface WeightCells {
  weight: string;
  percentage: string;
}

const toNumber = (cell: string) => Number(cell.replace('%', '').replace(',', '.').trim());
const add = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
const commonDivisor = (a: number, b: number): number => (b === 0 ? a : commonDivisor(b, a % b));

/**
 * The weight of each row, from the number of votes or from the percentage of all votes. Weights are
 * whole numbers, so 50%, 30% and 20% become 5, 3 and 2.
 */
export function readWeights(rows: readonly WeightCells[]): {
  weights: number[];
  areShares: boolean;
} {
  const ownWeights = rows.map(({ weight }) => (weight === '' ? 1 : Number(weight)));
  if (rows.every(({ percentage }) => percentage === '')) {
    return { weights: ownWeights, areShares: false };
  }

  const percentages = toPercentages(rows);
  if (rows.some(({ weight }) => weight !== '')) {
    const total = add(ownWeights);
    const isSame = percentages.every(
      (percentage, index) =>
        Math.abs(((ownWeights[index] ?? 0) / total) * 100 - percentage) <= 0.01,
    );
    if (!isSame) {
      throw badRequest(
        'INVALID_FILE',
        'The columns weight and weightPercentage do not say the same. Empty one of the two.',
      );
    }
    return { weights: ownWeights, areShares: false };
  }

  const units = percentages.map((percentage) => Math.round(percentage * UNITS_PER_PERCENT));
  const divisor = units.reduce(commonDivisor, 0);
  return { weights: units.map((unit) => unit / divisor), areShares: true };
}

function toPercentages(rows: readonly WeightCells[]): number[] {
  const values = rows.map(({ percentage }) => (percentage === '' ? 0 : toNumber(percentage)));
  const wrong = values.findIndex((value) => !(value * UNITS_PER_PERCENT >= 0.5));
  if (wrong >= 0) {
    throw badRequest('INVALID_FILE', `Row ${wrong + 2}: weightPercentage has to be more than 0%`);
  }
  // Without a percent sign, 0.075 can be how somebody writes 7.5%
  const areFractions =
    rows.every(({ percentage }) => !percentage.includes('%')) &&
    Math.abs(add(values) - 1) <= ROUNDING / 100;
  const percentages = areFractions ? values.map((value) => value * 100) : values;
  const total = add(percentages);
  if (Math.abs(total - 100) > ROUNDING) {
    throw badRequest(
      'INVALID_FILE',
      `The percentages add up to ${Number(total.toFixed(3))}% instead of 100%`,
    );
  }
  return percentages;
}
