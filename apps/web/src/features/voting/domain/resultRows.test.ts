import type { BallotResultDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { resultRows } from './resultRows';

const names = { abstained: 'Abstentions', absent: 'Did not vote' };

const ballot = (
  countedOver: BallotResultDto['majority']['countedOver'],
  isApproval: boolean,
): BallotResultDto => ({
  ballotId: 'ballot',
  text: 'Question',
  majority: {
    id: 'SIMPLE',
    name: 'Simple',
    needed: { numerator: 1, denominator: 2 },
    isInclusive: false,
    countedOver,
  },
  isApproval,
  castWeight: 80,
  validWeight: 60,
  abstainWeight: 20,
  absentWeight: 20,
  winnerOptionId: null,
  metThreshold: false,
  isTie: false,
  options: [
    { optionId: 'a', label: 'A', weight: 20, rawPercent: 20, validPercent: 33.33 },
    { optionId: 'b', label: 'B', weight: 40, rawPercent: 40, validPercent: 66.67 },
  ],
});

const percentages = (countedOver: Parameters<typeof ballot>[0]) =>
  resultRows(ballot(countedOver, true), names)
    .slice(-2)
    .map((row) => row.percent);

describe('resultRows', () => {
  it('puts the candidate with the most votes first, and keeps the order of yes and no', () => {
    const order = (isApproval: boolean) =>
      resultRows(ballot('VOTES_FOR_OPTIONS', isApproval), names).map((row) => row.label);
    expect(order(false)).toEqual(['B', 'A', 'Abstentions', 'Did not vote']);
    expect(order(true)).toEqual(['A', 'B', 'Abstentions', 'Did not vote']);
  });

  it('gives a percentage only to votes that the majority is counted over', () => {
    expect(percentages('VOTES_FOR_OPTIONS')).toEqual([null, null]);
    expect(percentages('VOTES_CAST')).toEqual([25, null]);
    expect(percentages('ALL_VOTES')).toEqual([20, 20]);
  });

  it('counts the raw results over all votes, whatever the majority is', () => {
    const raw = resultRows(ballot('VOTES_FOR_OPTIONS', true), names, true);
    expect(raw.map((row) => row.percent)).toEqual([20, 40, 20, 20]);
  });
});
