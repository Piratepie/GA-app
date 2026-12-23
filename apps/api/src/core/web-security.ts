import { STREAM_PLAYER_ORIGINS } from '@ga-app/shared';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types.js';
import { forbidden } from './errors.js';

/**
 * Everything comes from our own server, except the player of the live stream, which loads only after
 * somebody chooses to watch. Inline styles are needed by the editor and the charts.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `frame-src ${Object.values(STREAM_PLAYER_ORIGINS).join(' ')}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Refuses changes that a page of another site sends with the user's cookie. */
export function rejectForeignOrigin(appOrigin: string): MiddlewareHandler<AppEnv> {
  const allowed = new URL(appOrigin).origin;
  return async (c, next) => {
    const origin = c.req.header('origin');
    // Browsers always send Origin with a change; scripts and tests do not have to
    if (!READ_METHODS.has(c.req.method) && origin !== undefined && origin !== allowed) {
      throw forbidden('FOREIGN_ORIGIN', 'This request came from another website');
    }
    await next();
  };
}

/** File names in /assets contain a hash of the content, so browsers can keep those files. */
export const webCacheHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  if (c.res.status >= 400 || c.req.path.startsWith('/api/')) return;
  const isHashed = c.req.path.startsWith('/assets/') && !isHtml(c);
  c.header('Cache-Control', isHashed ? 'public, max-age=31536000, immutable' : 'no-cache');
};

function isHtml(c: Context): boolean {
  return c.res.headers.get('content-type')?.startsWith('text/html') ?? false;
}
