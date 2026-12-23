import type { PushKeyDto, PushStatusDto } from '@ga-app/shared';
import { apiGet, apiPost, apiPut } from './api';
import { IS_REHEARSAL } from './basePath';

/** `needs-home-screen`: an iPhone or iPad only allows it for apps on the home screen. */
export type PushSupport = 'supported' | 'needs-home-screen' | 'unsupported';

export function pushSupport(): PushSupport {
  // The browser has one address for the whole site, and that one belongs to the real app
  if (IS_REHEARSAL) return 'unsupported';
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
    return 'supported';
  }
  // An iPad says that it is a Mac, but a Mac has no touch screen.
  const isIos =
    /iPhone|iPad/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return isIos ? 'needs-home-screen' : 'unsupported';
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'supported') return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Whether this device gets the notifications of the person who is signed in. The server forgets
 * the device if it still belonged to somebody else, so nobody reads the news of the person before.
 */
export async function isPushOn(): Promise<boolean> {
  const subscription = await currentSubscription();
  if (!subscription || Notification.permission !== 'granted') return false;
  const { endpoint } = subscription;
  return (await apiPost<PushStatusDto>('/notifications/push/check', { endpoint })).isOn;
}

/** Call it from a tap: browsers do not ask for permission otherwise. False when it is refused. */
export async function switchPushOn(): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  const [{ publicKey }] = await Promise.all([
    apiGet<PushKeyDto>('/notifications/push'),
    navigator.serviceWorker.register('/sw.js'),
  ]);
  const { pushManager } = await navigator.serviceWorker.ready;
  // One that was made with other keys cannot be used any more.
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  const { endpoint, keys } = subscription.toJSON();
  await apiPut<PushStatusDto>('/notifications/push', { endpoint, keys });
  return true;
}

export async function switchPushOff(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  // This first, so that it also stops when the server cannot be reached.
  await subscription.unsubscribe();
  await apiPost<PushStatusDto>('/notifications/push/remove', { endpoint });
}
