import { describe, expect, it } from 'vitest';
import { mattersNow } from './mattersNow';

describe('mattersNow', () => {
  it('shows the votes of the current assembly', () => {
    expect(mattersNow({ status: 'PUBLISHED', eventId: 'now' }, 'now')).toBe(true);
    expect(mattersNow({ status: 'PUBLISHED', eventId: 'earlier' }, 'now')).toBe(false);
  });

  it('never hides an open vote', () => {
    expect(mattersNow({ status: 'OPEN', eventId: 'other' }, 'now')).toBe(true);
  });

  it('shows what it cannot place', () => {
    expect(mattersNow({ status: 'ENDED', eventId: null }, 'now')).toBe(true);
    expect(mattersNow({ status: 'ENDED', eventId: 'other' }, undefined)).toBe(true);
  });
});
