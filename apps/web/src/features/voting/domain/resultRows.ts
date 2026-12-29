import { type BallotResultDto, CountedOver } from '@ga-app/shared';

export interface ResultRow {
  id: string;
  label: string;
  weight: number;
  /** Null when the majority is not counted over these votes. */
  percent: number | null;
  color: string;
}

const OPTION_COLORS = [
  'text-chart-1',
  'text-chart-2',
  'text-chart-3',
  'text-chart-4',
  'text-chart-5',
];
const YES_NO_COLORS = ['text-chart-for', 'text-chart-against'];
const OTHER_COLOR = 'text-chart-neutral';

const share = (weight: number, total: number) =>
  total === 0 ? 0 : Math.round((weight * 10_000) / total) / 100;

/**
 * The result of a ballot, one row for each option and then for who chose nothing. Candidates come
 * with the most votes first; a yes or no question keeps its own order. The rows with a percentage
 * are together the whole that the majority is counted over.
 */
export function resultRows(
  ballot: BallotResultDto,
  names: { abstained: string; absent: string },
): ResultRow[] {
  const { countedOver } = ballot.majority;
  const sorted = ballot.isApproval
    ? ballot.options
    : ballot.options.toSorted((a, b) => b.weight - a.weight);
  const colors = ballot.isApproval ? YES_NO_COLORS : OPTION_COLORS;
  const total =
    ballot.validWeight +
    (countedOver === CountedOver.VOTES_FOR_OPTIONS ? 0 : ballot.abstainWeight) +
    (countedOver === CountedOver.ALL_VOTES ? ballot.absentWeight : 0);
  return [
    ...sorted.map(({ optionId, label, weight, validPercent }, index) => ({
      id: optionId,
      label,
      weight,
      percent: validPercent,
      color: colors[index] ?? OTHER_COLOR,
    })),
    {
      id: 'abstained',
      label: names.abstained,
      weight: ballot.abstainWeight,
      percent:
        countedOver === CountedOver.VOTES_FOR_OPTIONS ? null : share(ballot.abstainWeight, total),
      color: OTHER_COLOR,
    },
    {
      id: 'absent',
      label: names.absent,
      weight: ballot.absentWeight,
      percent: countedOver === CountedOver.ALL_VOTES ? share(ballot.absentWeight, total) : null,
      color: 'text-track',
    },
  ];
}
