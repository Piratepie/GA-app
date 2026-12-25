import { useEffect, useRef, useSyncExternalStore } from 'react';

type Handlers = Record<string, (data: unknown) => void>;

/** What the server sends by itself: `connected` first, then a `ping` every 25 seconds. */
const SIGNS_OF_LIFE = ['connected', 'ping'];
/** Two missed pings. A phone that lost its network can keep a dead stream open for minutes. */
const MAX_SILENCE_MS = 60_000;

const openCounts = new Map<string, number>();
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) listener();
}

function setStreamOpen(url: string, isOpen: boolean) {
  const prev = openCounts.get(url) ?? 0;
  const next = isOpen ? prev + 1 : Math.max(0, prev - 1);
  if (next === 0) openCounts.delete(url);
  else openCounts.set(url, next);
  if (prev > 0 !== next > 0) notifyListeners();
}

function subscribeConnection(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether events from `url` arrive now. Only then can a screen do without asking by itself. */
export function useEventSourceConnected(url: string | null): boolean {
  return useSyncExternalStore(
    subscribeConnection,
    () => (url ? (openCounts.get(url) ?? 0) > 0 : false),
    () => false,
  );
}

function parseEventData(raw: unknown): unknown {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Subscribes to a Server-Sent Events stream while `url` is set. The browser reconnects by itself;
 * `onReconnect` runs afterwards, because events sent in between are lost.
 * Returns whether events arrive now.
 */
export function useEventSource(
  url: string | null,
  handlers: Handlers,
  onReconnect: () => void,
): boolean {
  const latest = useRef({ handlers, onReconnect });
  useEffect(() => {
    latest.current = { handlers, onReconnect };
  });
  const eventNames = Object.keys(handlers).sort().join(' ');

  useEffect(() => {
    if (!url || typeof EventSource === 'undefined') return;
    let opened = false;
    let isOpen = false;
    const mark = (next: boolean) => {
      if (isOpen === next) return;
      isOpen = next;
      setStreamOpen(url, next);
    };

    let silence: ReturnType<typeof setTimeout> | undefined;
    // Not `onopen`: that also fires when a proxy on the way holds the events back
    const handleSignOfLife = () => {
      clearTimeout(silence);
      silence = setTimeout(() => mark(false), MAX_SILENCE_MS);
      mark(true);
    };

    const source = new EventSource(url, { withCredentials: true });
    for (const name of SIGNS_OF_LIFE) source.addEventListener(name, handleSignOfLife);
    source.onopen = () => {
      if (opened) latest.current.onReconnect();
      opened = true;
    };
    source.onerror = () => {
      clearTimeout(silence);
      mark(false);
    };
    for (const name of eventNames.split(' ')) {
      source.addEventListener(name, (event) => {
        latest.current.handlers[name]?.(parseEventData(event.data));
      });
    }
    // A short drop does not always break the stream, but may still have lost events
    const handleOnline = () => latest.current.onReconnect();
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      clearTimeout(silence);
      mark(false);
      source.close();
    };
  }, [url, eventNames]);

  return useEventSourceConnected(url);
}
