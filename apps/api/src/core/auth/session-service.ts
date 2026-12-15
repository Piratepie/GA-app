import crypto from 'node:crypto';
import type { Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import type { Env } from '../../env.js';
import type { PrismaClient, Session } from '../../generated/prisma/client.js';
import { isSecureCookieEnv, SESSION_COOKIE_NAME, sha256Hex } from '../permissions/middleware.js';

export const RETURN_TO_COOKIE_NAME = 'ga_return_to';

export async function createSession(
  prisma: PrismaClient,
  userId: string,
  meta: { ipAddress?: string | null; userAgent?: string | null },
  ttlDays: number,
): Promise<{ session: Session; rawToken: string }> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      id: tokenHash,
      userId,
      expiresAt,
      lastSeenAt: now,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    },
  });

  return { session, rawToken };
}

export function setSessionCookie(c: Context, rawToken: string, env: Env): void {
  setCookie(c, SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: isSecureCookieEnv(env),
    maxAge: env.SESSION_TTL_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(c: Context, env: Env): void {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: isSecureCookieEnv(env),
  });
}

export { sanitizeReturnTo } from '@ga-app/shared';
