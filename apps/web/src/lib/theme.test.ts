import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const script = readFileSync('public/theme.js', 'utf8');
const isDark = () => document.documentElement.classList.contains('dark');

/** jsdom has no matchMedia. The returned function switches the device to light or dark. */
function setUpDevice(initial: boolean) {
  const device = Object.assign(new EventTarget(), { matches: initial });
  vi.stubGlobal('matchMedia', () => device);
  return (matches: boolean) => {
    device.matches = matches;
    device.dispatchEvent(new Event('change'));
  };
}

const loadTheme = () => import('./theme');

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  document.documentElement.className = '';
});
afterEach(() => vi.unstubAllGlobals());

describe('theme', () => {
  it.each([
    [null, false, false],
    [null, true, true],
    ['auto', true, true],
    ['light', true, false],
    ['dark', false, true],
    ['something else', true, true],
  ])('with choice %s and a dark device %s, dark is %s', async (choice, deviceDark, expected) => {
    setUpDevice(deviceDark);
    if (choice) localStorage.setItem('theme', choice);

    // While the page loads
    new Function(script)();
    expect(isDark()).toBe(expected);

    // Once the app runs, it has to come to the same answer
    document.documentElement.className = '';
    await loadTheme();
    window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }));
    expect(isDark()).toBe(expected);
  });

  it('follows the device until somebody chooses', async () => {
    const switchDevice = setUpDevice(false);
    const { setThemeChoice } = await loadTheme();
    switchDevice(true);
    expect(isDark()).toBe(true);

    setThemeChoice('light');
    expect(isDark()).toBe(false);
    expect(localStorage.getItem('theme')).toBe('light');
    switchDevice(false);
    switchDevice(true);
    expect(isDark()).toBe(false);

    setThemeChoice('auto');
    expect(isDark()).toBe(true);
  });

  it('works when the browser blocks storage', async () => {
    setUpDevice(true);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    new Function(script)();
    expect(isDark()).toBe(true);
    const { setThemeChoice } = await loadTheme();
    setThemeChoice('light');
    expect(isDark()).toBe(false);
  });
});
