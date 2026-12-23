import { describe, expect, it } from 'vitest';
import { findOwnOrganisation } from './own-organisation.js';

const BELGIUM = { code: 'BE', name: 'Belgium' };
const CZECHIA = { code: 'CZ', name: 'Czechia' };
const LIST = [BELGIUM, CZECHIA];

describe('findOwnOrganisation', () => {
  it('goes by the section code first, then by the country', () => {
    const find = (sectionCode: string, country: string) =>
      findOwnOrganisation({ sectionCode, country }, LIST);
    expect(find('cz-prag-esn', 'Czech Republic')).toBe(CZECHIA);
    expect(find('', 'belgium ')).toBe(BELGIUM);
    expect(find('XX-TEST', 'Belgium')).toBe(BELGIUM);
    expect(find('', '')).toBeUndefined();
    expect(find('IT-ROMA-ESN', 'Italy')).toBeUndefined();
  });
});
