import { describe, expect, it } from 'vitest';
import { peoplePerInterval, ranking } from './statistics';

describe('statistics', () => {
  it('adds up the countries of every interval', () => {
    expect(
      peoplePerInterval({
        timePoints: ['a', 'b'],
        byCountry: { Italy: [1, 0], Netherlands: [2, 3] },
      }),
    ).toEqual([
      { start: 'a', people: 3 },
      { start: 'b', people: 3 },
    ]);
    expect(peoplePerInterval({ timePoints: ['a'], byCountry: {} })).toEqual([
      { start: 'a', people: 0 },
    ]);
  });

  it('ranks by people, then by name', () => {
    expect(
      ranking({ Spain: 1, Italy: 1, Malta: 4 }, (name) => name).map(({ label }) => label),
    ).toEqual(['Malta', 'Italy', 'Spain']);
  });
});
