import { describe, expect, it } from 'vitest';
import { sectionColor } from './sectionColor';

describe('sectionColor', () => {
  it('gives every page of a section the same colour', () => {
    expect(sectionColor('/topics')).toBe('bg-esn-cyan');
    expect(sectionColor('/topics/123/live')).toBe('bg-esn-cyan');
  });

  it('is dark blue elsewhere, also for sections it does not know', () => {
    expect(sectionColor('/dashboard')).toBe('bg-esn-dark-blue');
    expect(sectionColor('/something-new')).toBe('bg-esn-dark-blue');
    expect(sectionColor('/')).toBe('bg-esn-dark-blue');
  });
});
