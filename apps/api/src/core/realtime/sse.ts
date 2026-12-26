import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { AppEnv } from '../../types.js';
import type { RealtimeHub } from './hub.js';

/** `useEventSource.ts` in the web app takes a longer silence for a dead line. */
const HEARTBEAT_INTERVAL_MS = 25_000;

export function createSseResponse(c: Context<AppEnv>, hub: RealtimeHub, channel: string): Response {
  const userId = c.get('user')?.id;
  const sessionId = c.get('session')?.id;
  hub.assertCanSubscribe();

  c.header('Cache-Control', 'no-cache, no-transform');
  c.header('X-Accel-Buffering', 'no');

  return streamSSE(c, async (stream) => {
    let closed = false;
    let resolveDone: (() => void) | null = null;
    const donePromise = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });

    const finish = () => {
      if (closed) return;
      closed = true;
      resolveDone?.();
    };

    const unsubscribe = hub.subscribe(channel, {
      userId,
      sessionId,
      send: async (event, payload, serialized) => {
        if (closed) return;
        await stream.writeSSE({
          event,
          data: serialized ?? JSON.stringify(payload),
        });
      },
      close: () => {
        finish();
      },
    });

    const heartbeat = setInterval(() => {
      if (closed) return;
      void stream
        .writeSSE({
          event: 'ping',
          data: JSON.stringify({ timestamp: new Date().toISOString() }),
        })
        .catch(() => {
          finish();
        });
    }, HEARTBEAT_INTERVAL_MS);

    stream.onAbort(() => {
      finish();
    });

    try {
      await stream.writeSSE({
        event: 'connected',
        data: JSON.stringify({ channel, timestamp: new Date().toISOString() }),
      });

      await donePromise;
    } finally {
      clearInterval(heartbeat);
      unsubscribe();
    }
  });
}
