import { useEffect, useRef } from 'react';

type Handlers = Record<string, (data: unknown) => void>;

function parseEventData(raw: unknown): unknown {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 30_000;
/** The server sends a ping every 25 seconds. After this long without one, the line is dead. */
const SILENCE_MS = 60_000;

/**
 * Subscribes to a Server-Sent Events stream while `url` is set, and never gives up. A browser
 * reconnects by itself after a lost connection, but not after an error page, such as the one
 * people get while the app restarts. It also does not always notice that the Wi-Fi is gone.
 * `onReconnect` runs afterwards, because events sent in between are lost.
 */
export function useEventSource(url: string | null, handlers: Handlers, onReconnect: () => void) {
  const latest = useRef({ handlers, onReconnect });
  useEffect(() => {
    latest.current = { handlers, onReconnect };
  });
  const eventNames = Object.keys(handlers).sort().join(' ');

  useEffect(() => {
    if (!url || typeof EventSource === 'undefined') return;
    let source: EventSource;
    let hasMissedEvents = false;
    let failures = 0;
    let retry: number | undefined;
    let silence: number | undefined;

    const heardSomething = () => {
      window.clearTimeout(silence);
      silence = window.setTimeout(() => {
        hasMissedEvents = true;
        connect();
      }, SILENCE_MS);
    };
    const connect = () => {
      window.clearTimeout(retry);
      source?.close();
      source = new EventSource(url, { withCredentials: true });
      heardSomething();
      source.onopen = () => {
        failures = 0;
        heardSomething();
        if (hasMissedEvents) latest.current.onReconnect();
        hasMissedEvents = false;
      };
      source.onerror = () => {
        hasMissedEvents = true;
        if (source.readyState !== EventSource.CLOSED) return;
        window.clearTimeout(silence);
        // A different moment for everybody, so that a restarted server does not get them all at once
        const longest = Math.min(FIRST_RETRY_MS * 2 ** failures, LONGEST_RETRY_MS);
        failures += 1;
        retry = window.setTimeout(connect, longest * (0.5 + Math.random() / 2));
      };
      source.addEventListener('ping', heardSomething);
      for (const name of eventNames.split(' ')) {
        source.addEventListener(name, (event) => {
          heardSomething();
          latest.current.handlers[name]?.(parseEventData(event.data));
        });
      }
    };
    connect();

    // A short drop does not always break the stream, but may still have lost events
    const handleOnline = () => {
      if (source.readyState === EventSource.CLOSED) connect();
      latest.current.onReconnect();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.clearTimeout(retry);
      window.clearTimeout(silence);
      source.close();
    };
  }, [url, eventNames]);
}
