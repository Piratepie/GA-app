import { describe, expect, it } from 'vitest';
import { callingOrder } from './calling-order.js';

const SEATS = [
  { voterIdentifier: 'NL', label: 'Netherlands' },
  { voterIdentifier: 'BE', label: 'Belgium' },
  { voterIdentifier: 'IT', label: 'Italy' },
  { voterIdentifier: 'AT', label: 'Austria' },
];
const namesFrom = (start: { code: string; name: string }) =>
  callingOrder(SEATS, start)?.map((seat) => seat.label);

describe('callingOrder', () => {
  it('starts at the picked organisation and goes on from A after the last one', () => {
    expect(namesFrom({ code: 'IT', name: 'Italy' })).toEqual([
      'Italy',
      'Netherlands',
      'Austria',
      'Belgium',
    ]);
    expect(namesFrom({ code: 'AT', name: 'Austria' })?.[0]).toBe('Austria');
    expect(namesFrom({ code: 'NL', name: 'Netherlands' })?.[1]).toBe('Austria');
  });

  it('finds the seat by name when the voter list has other codes', () => {
    expect(namesFrom({ code: 'BEL', name: 'belgium ' })?.[0]).toBe('Belgium');
  });

  it('says so when the organisation is not in the list, and leaves the list itself alone', () => {
    expect(namesFrom({ code: 'FR', name: 'France' })).toBeUndefined();
    expect(callingOrder([], { code: 'FR', name: 'France' })).toBeNull();
    expect(SEATS[0]?.label).toBe('Netherlands');
  });
});
