import { useSyncExternalStore } from 'react';
import { IS_REHEARSAL } from './basePath';

/** What Chrome, Edge and Samsung Internet send when the app can be installed. Not in TypeScript yet. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** `prompt`: the browser asks it itself. With the others, people follow steps in their browser. */
export type InstallWay = 'prompt' | 'ios' | 'mac' | 'firefox-android';

const listeners = new Set<() => void>();
let promptEvent: InstallPromptEvent | null = null;
let wasJustInstalled = false;

function update(event: InstallPromptEvent | null) {
  promptEvent = event;
  for (const listener of listeners) listener();
}

// From the start, because the browser sends it only once. A rehearsal is not an app of its own.
if (!IS_REHEARSAL) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    wasJustInstalled = false;
    update(event as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => {
    wasJustInstalled = true;
    update(null);
  });
}

export function isIos(): boolean {
  // An iPad says that it is a Mac, but a Mac has no touch screen.
  return (
    /iPhone|iPad/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

const isOpenAsApp = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  // Older iPhones
  ('standalone' in navigator && navigator.standalone === true);

/** Null when the app is installed already, or when this browser cannot do it. */
export function installWay(): InstallWay | null {
  if (IS_REHEARSAL || wasJustInstalled || isOpenAsApp()) return null;
  if (promptEvent) return 'prompt';
  const { userAgent } = navigator;
  // The browser inside apps such as Instagram has no "Safari" in its name and cannot install.
  if (isIos()) return /Safari\//.test(userAgent) ? 'ios' : null;
  if (/Android.*Firefox\//.test(userAgent)) return 'firefox-android';
  // Safari can do it from version 17. Only Safari has "Version" in its name on a Mac.
  const safari = /Macintosh.*Version\/(\d+).*Safari\//.exec(userAgent);
  return safari && Number(safari[1]) >= 17 ? 'mac' : null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useInstallWay = () => useSyncExternalStore(subscribe, installWay);

/** Opens the window of the browser. Call it from a tap. True when somebody chose to install. */
export async function askToInstall(): Promise<boolean> {
  const event = promptEvent;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  // It works only once. The browser sends a new one when it may be asked again.
  if (promptEvent === event) update(null);
  return outcome === 'accepted';
}
