import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const APPLE = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
const IPHONE = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${APPLE}`;
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0';

function setUpDevice(userAgent: string, { touchPoints = 0, isApp = false } = {}) {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: touchPoints });
  vi.stubGlobal('matchMedia', () => ({ matches: isApp }));
}

/** What Chrome sends. The answer is what somebody presses in the window of the browser. */
function offerToInstall(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(async () => undefined);
  window.dispatchEvent(Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) }));
  return { event, prompt };
}

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('installWay', () => {
  it.each([
    ['Safari on an iPhone', `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, 5, 'ios'],
    ['Chrome on an iPhone', `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5, 'ios'],
    ['the browser inside Instagram', `${IPHONE} Mobile/15E148 Instagram 400.0`, 5, null],
    [
      'an iPad, which says that it is a Mac',
      `${MAC} ${APPLE} Version/26.1 Safari/605.1.15`,
      5,
      'ios',
    ],
    ['Safari on a Mac', `${MAC} ${APPLE} Version/26.1 Safari/605.1.15`, 0, 'mac'],
    ['an old Safari on a Mac', `${MAC} ${APPLE} Version/16.6 Safari/605.1.15`, 0, null],
    ['Chrome on a Mac that offers nothing', `${MAC} ${CHROME} Safari/537.36`, 0, null],
    [
      'Firefox on Android',
      'Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0',
      5,
      'firefox-android',
    ],
    [
      'Firefox on Windows',
      'Mozilla/5.0 (Windows NT 10.0; rv:146.0) Gecko/20100101 Firefox/146.0',
      0,
      null,
    ],
  ])('%s', async (_, userAgent, touchPoints, expected) => {
    setUpDevice(userAgent, { touchPoints });
    const { installWay } = await import('./install');
    expect(installWay()).toBe(expected);

    setUpDevice(userAgent, { touchPoints, isApp: true });
    expect(installWay()).toBeNull();
  });

  it('uses the window of the browser once, and stops after installing', async () => {
    setUpDevice(`${MAC} ${CHROME} Safari/537.36`);
    const { askToInstall, installWay } = await import('./install');
    expect(await askToInstall()).toBe(false);

    const refused = offerToInstall('dismissed');
    expect(refused.event.defaultPrevented).toBe(true);
    expect(installWay()).toBe('prompt');
    expect(await askToInstall()).toBe(false);
    expect(refused.prompt).toHaveBeenCalledOnce();
    expect(installWay()).toBeNull();

    offerToInstall('accepted');
    expect(await askToInstall()).toBe(true);
    window.dispatchEvent(new Event('appinstalled'));
    expect(installWay()).toBeNull();
  });

  it('offers nothing in a rehearsal', async () => {
    window.history.replaceState(null, '', '/rehearsal/dashboard');
    setUpDevice(`${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, { touchPoints: 5 });
    const { installWay } = await import('./install');
    offerToInstall('accepted');
    expect(installWay()).toBeNull();
  });
});
