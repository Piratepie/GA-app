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

/**
 * Subscribes to a Server-Sent Events stream while `url` is set. The browser reconnects by itself;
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
    let opened = false;
    const source = new EventSource(url, { withCredentials: true });
    source.onopen = () => {
      if (opened) latest.current.onReconnect();
      opened = true;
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
      source.close();
    };
  }, [url, eventNames]);
}
