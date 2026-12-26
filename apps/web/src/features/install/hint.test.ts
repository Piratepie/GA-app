import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHintDue, readHintHistory, saveHintHistory } from './hint';

const day = (date: string) => new Date(`${date}T12:00:00Z`);

describe('isHintDue', () => {
  it.each([
    ['never closed', [], null, '2027-03-01', true],
    ['closed yesterday', ['2027-02-28'], null, '2027-03-01', false],
    ['closed a month ago', ['2027-01-30'], null, '2027-03-01', true],
    ['closed before the week of the assembly', ['2027-04-25'], '2027-05-10', '2027-05-03', true],
    [
      'closed, and the assembly is still far away',
      ['2027-04-25'],
      '2027-05-10',
      '2027-05-02',
      false,
    ],
    ['closed in the week of the assembly', ['2027-05-04'], '2027-05-10', '2027-05-06', false],
    ['closed, on the first day of the assembly', ['2027-04-25'], '2027-05-10', '2027-05-10', true],
    ['closed, and the assembly has begun', ['2027-04-25'], '2027-05-10', '2027-05-11', false],
    [
      'closed three times',
      ['2026-01-01', '2026-03-01', '2026-05-01'],
      '2027-05-10',
      '2027-05-06',
      false,
    ],
  ])('%s', (_, closings, startsOn, today, expected) => {
    expect(isHintDue(closings.map(day), startsOn, day(today))).toBe(expected);
  });

  it('stays away once somebody has the app', () => {
    expect(isHintDue('added', '2027-05-10', day('2027-05-06'))).toBe(false);
  });
});

describe('the history in the browser', () => {
  beforeEach(() => localStorage.clear());

  it('survives closing the app', () => {
    expect(readHintHistory()).toEqual([]);
    const closings = [day('2027-01-01'), day('2027-02-01')];
    saveHintHistory(closings);
    expect(readHintHistory()).toEqual(closings);
    saveHintHistory('added');
    expect(readHintHistory()).toBe('added');
  });

  it('ignores what it cannot read, and storage that is blocked', () => {
    localStorage.setItem('install-hint', 'something else');
    expect(readHintHistory()).toEqual([]);
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readHintHistory()).toEqual([]);
    blocked.mockRestore();
  });
});
