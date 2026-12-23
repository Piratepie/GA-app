import { describe, expect, it } from 'vitest';
import { evaluateQuorum } from './quorum.js';

const seats = (...list: Array<[weight: number, isPresent: boolean]>) =>
  list.map(([weight, isPresent]) => ({ weight, isPresent }));
const plain = (present: number, total: number) =>
  Array.from({ length: total }, (_, i) => ({ weight: 1, isPresent: i < present }));

describe('evaluateQuorum', () => {
  it('needs more than half of the votes, not exactly half', () => {
    expect(evaluateQuorum('HALF_OF_VOTES', seats([50, true], [50, false])).isMet).toBe(false);
    expect(evaluateQuorum('HALF_OF_VOTES', seats([51, true], [49, false])).isMet).toBe(true);
  });

  it('can count votes and seats differently', () => {
    const oneLarge = seats([60, true], [20, false], [20, false]);
    expect(evaluateQuorum('HALF_OF_VOTES', oneLarge).isMet).toBe(true);
    expect(evaluateQuorum('HALF_OF_SEATS', oneLarge)).toEqual({
      isMet: false,
      presentSeats: 1,
      totalSeats: 3,
      presentWeight: 60,
      totalWeight: 100,
    });
  });

  it('accepts exactly four fifths of the seats', () => {
    expect(evaluateQuorum('FOUR_FIFTHS_OF_SEATS', plain(8, 10)).isMet).toBe(true);
    expect(evaluateQuorum('FOUR_FIFTHS_OF_SEATS', plain(7, 10)).isMet).toBe(false);
  });

  it('is never met without seats, unless no quorum is needed', () => {
    expect(evaluateQuorum('HALF_OF_VOTES', []).isMet).toBe(false);
    expect(evaluateQuorum('HALF_OF_SEATS', []).isMet).toBe(false);
    expect(evaluateQuorum('FOUR_FIFTHS_OF_SEATS', []).isMet).toBe(false);
    expect(evaluateQuorum('NONE', []).isMet).toBe(true);
  });
});
