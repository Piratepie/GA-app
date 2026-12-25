import type { GaEventDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { currentEvent } from './currentEvent';

const event = (name: string, startsOn: string | null, createdAt = '2026-01-01T00:00:00.000Z') =>
  ({ id: name, name, startsOn, archivedAt: null, createdAt, updatedAt: createdAt }) as GaEventDto;

const autumn = event('Autumn 2026', '2026-11-12');
const spring = event('Spring 2027', '2027-05-06');
const later = event('Autumn 2027', '2027-11-11');
const undated = event('No date yet', null, '2026-12-01T00:00:00.000Z');
const all = [later, undated, autumn, spring];

const on = (day: string, events = all) => currentEvent(events, new Date(`${day}T10:00:00Z`))?.name;

describe('currentEvent', () => {
  it('stays on an assembly while it goes on, also when the next one is already planned', () => {
    expect(on('2027-05-06')).toBe('Spring 2027');
    expect(on('2027-05-12')).toBe('Spring 2027');
    expect(on('2027-05-13')).toBe('Autumn 2027');
  });

  it('takes the next assembly between two', () => {
    expect(on('2026-12-25')).toBe('Spring 2027');
  });

  it('takes the last assembly when nothing is planned', () => {
    expect(on('2028-01-01')).toBe('Autumn 2027');
  });

  it('takes the newest event when none has a date', () => {
    expect(on('2026-12-25', [event('Old', null), undated])).toBe('No date yet');
    expect(on('2026-12-25', [])).toBeUndefined();
  });
});
