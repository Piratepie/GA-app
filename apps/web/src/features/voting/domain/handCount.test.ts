import { describe, expect, it } from 'vitest';
import { countPerSeat, countsFrom, countTogether, seatChoicesFrom } from './handCount';

const session = {
  tickets: [{ id: 'nl' }, { id: 'it' }],
  ballots: [{ id: 'budget', options: [{ id: 'yes' }, { id: 'no' }] }],
};

describe('a count of raised hands', () => {
  it('sends a number for every option, and zero for a field that is empty', () => {
    const counts = { budget: { yes: '3', no: '', abstain: '1' } };
    expect(countTogether(session, counts, new Set(['nl']))).toEqual({
      participantSeatIds: ['nl'],
      ballotCounts: [{ ballotId: 'budget', optionWeights: { yes: 3, no: 0 }, abstainWeight: 1 }],
    });
  });

  it('leaves out seats that somebody removed while the count was open', () => {
    expect(countTogether(session, {}, new Set(['nl', 'gone'])).participantSeatIds).toEqual(['nl']);
    const choices = { budget: { nl: 'yes', gone: 'no' } };
    expect(countPerSeat(session, choices).ballotCounts[0]?.seatChoices).toEqual({ nl: 'yes' });
  });

  it('sends an abstention without an option, and reads it back the same', () => {
    const { ballotCounts } = countPerSeat(session, { budget: { nl: 'yes', it: 'abstain' } });
    expect(ballotCounts).toEqual([{ ballotId: 'budget', seatChoices: { nl: 'yes', it: null } }]);
    const saved = {
      ballots: [
        {
          ballotId: 'budget',
          abstainWeight: 2,
          options: [{ optionId: 'yes', weight: 3 }],
          seatChoices: { nl: 'yes', it: null },
        },
      ],
    } as unknown as Parameters<typeof countsFrom>[0];
    expect(seatChoicesFrom(saved)).toEqual({ budget: { nl: 'yes', it: 'abstain' } });
    expect(countsFrom(saved)).toEqual({ budget: { yes: '3', abstain: '2' } });
  });
});
