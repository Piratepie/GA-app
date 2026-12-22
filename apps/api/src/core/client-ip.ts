import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';
import type { AppEnv } from '../types.js';

/**
 * Best-effort client address. X-Forwarded-For is only honoured with TRUST_PROXY=true, because a
 * client that connects directly can put anything in it.
 */
export function getClientIp(c: Context<AppEnv>): string {
  if (c.get('deps').env.TRUST_PROXY === 'true') {
    const forwarded = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim();
    if (forwarded) return forwarded;
  }
  try {
    return getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    // app.request() in tests has no underlying socket
    return 'unknown';
  }
}
