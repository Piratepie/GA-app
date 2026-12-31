import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATEGORY_COLOR_STYLES } from '@/lib/categoryColors';

const css = readFileSync('src/index.css', 'utf8');

function tokensOf(selector: string): Map<string, string> {
  const start = css.search(new RegExp(`^\\s*${selector} \\{$`, 'm'));
  const block = css.slice(start, css.indexOf('}', start));
  return new Map(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name = '', value = '']) => [
      name,
      value,
    ]),
  );
}

const light = tokensOf('.light');
const dark = new Map([...light, ...tokensOf('.dark')]);

function hexOf(theme: Map<string, string>, name: string): string {
  const value = theme.get(name) ?? '';
  const reference = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
  return reference ? hexOf(theme, reference) : value;
}

/** Relative luminance as defined by WCAG 2.1. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

describe('theme', () => {
  it('has the exact colours of the Visual Identity Manual', () => {
    expect(hexOf(light, 'esn-cyan')).toBe('#00aeef');
    expect(hexOf(light, 'esn-pink')).toBe('#ec008c');
    expect(hexOf(light, 'esn-green')).toBe('#7ac143');
    expect(hexOf(light, 'esn-orange')).toBe('#f47b20');
    expect(hexOf(light, 'esn-dark-blue')).toBe('#2e3192');
    expect(CATEGORY_COLOR_STYLES.ESNpink.bg).toBe(hexOf(light, 'esn-pink-fill'));
  });

  describe.each([
    ['light', light],
    ['dark', dark],
  ])('%s', (_name, theme) => {
    it.each([
      ['foreground', 'background'],
      ['foreground', 'surface'],
      ['foreground', 'workspace'],
      ['foreground', 'accent-surface'],
      ['muted-foreground', 'accent-surface'],
      ['accent-foreground', 'accent-surface'],
      ['rail-foreground', 'rail'],
      ['rail-foreground', 'rail-active'],
      ['rail-muted', 'rail'],
      ['rail-selected-foreground', 'rail-selected'],
      ['muted-foreground', 'background'],
      ['muted-foreground', 'surface'],
      ['esn-cyan-text', 'background'],
      ['esn-cyan-text', 'surface'],
      ['esn-orange-text', 'surface'],
      ['esn-pink-text', 'background'],
      ['esn-green-text', 'surface'],
      ['primary-foreground', 'primary'],
      ['primary-foreground', 'primary-hover'],
      ['destructive-foreground', 'destructive'],
      ['destructive-foreground', 'destructive-hover'],
      ['danger', 'background'],
      ['danger', 'surface'],
      ['danger-text', 'danger-surface'],
      ['warning', 'background'],
      ['warning-text', 'warning-surface'],
      ['danger', 'warning-surface'],
      ['success', 'background'],
      ['success-text', 'success-surface'],
    ])('%s is readable on %s', (text, behind) => {
      expect(contrast(hexOf(theme, text), hexOf(theme, behind))).toBeGreaterThanOrEqual(4.5);
    });

    it.each([
      ['rail-focus', 'rail'],
      ['rail-focus', 'rail-active'],
      ['success', 'track'],
      ['primary', 'track'],
      ['danger', 'danger-surface'],
      ['warning', 'warning-surface'],
      ['success', 'success-surface'],
    ])('%s stands out on %s', (shape, behind) => {
      expect(contrast(hexOf(theme, shape), hexOf(theme, behind))).toBeGreaterThanOrEqual(3);
    });

    it('shows the edge of an input and the focus ring', () => {
      expect(
        contrast(hexOf(theme, 'input-border'), hexOf(theme, 'background')),
      ).toBeGreaterThanOrEqual(3);
      expect(contrast(hexOf(theme, 'ring'), hexOf(theme, 'background'))).toBeGreaterThanOrEqual(3);
    });
  });

  it('has a pink on which white text can be read', () => {
    expect(contrast('#ffffff', hexOf(light, 'esn-pink-fill'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(CATEGORY_COLOR_STYLES))('category %s is readable', (_name, style) => {
    expect(contrast(style.fg, style.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
