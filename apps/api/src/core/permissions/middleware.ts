import crypto from 'node:crypto';
import type { Permission, SessionPermission } from '@ga-app/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import type { Env } from '../../env.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { AppEnv } from '../../types.js';
import { getClientIp } from '../client-ip.js';
import { forbidden, tooManyRequests, unauthorized } from '../errors.js';
import { FixedWindowLimiter } from '../rate-limit.js';
import { isLoginTooOldForTeam } from './administrators.js';
import { SESSION_ACCESS_INCLUDE, sessionPermissionsOf, withPermissions } from './effective.js';
import { tagPolicyMiddleware } from './policies.js';

const SLIDING_REFRESH_THROTTLE_MS = 60 * 60 * 1000;

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function isSecureCookieEnv(env: Env): boolean {
  return env.NODE_ENV === 'production' || env.APP_ORIGIN.startsWith('https://');
}

/**
 * Shared options for host-locked cookies. Under HTTPS, Hono prefixes the name with `__Host-`
 * so untrusted sibling subdomains cannot overwrite it via cookie tossing.
 */
export function hostCookieOptions(env: Env): CookieOptions {
  const common = { httpOnly: true, sameSite: 'Lax', path: '/' } as const;
  return isSecureCookieEnv(env) ? { ...common, secure: true, prefix: 'host' } : common;
}

export function getHostCookie(c: Context, name: string, env: Env): string | undefined {
  return isSecureCookieEnv(env) ? getCookie(c, name, 'host') : getCookie(c, name);
}

export function formatHostCookieName(name: string, env: Env): string {
  return isSecureCookieEnv(env) ? `__Host-${name}` : name;
}

/**
 * Loads the current session and fresh User row from PostgreSQL on every request.
 * Never caches roles/permissions so admin promotions/demotions and bans apply immediately.
 */
export function sessionLoaderMiddleware(prisma: PrismaClient, env: Env): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('user', null);
    c.set('session', null);
    c.set('guestTicketId', null);

    const rawToken = getHostCookie(c, env.SESSION_COOKIE_NAME, env);
    if (!rawToken) {
      await next();
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await prisma.session.findUnique({
      where: { id: tokenHash },
      include: { user: true },
    });

    if (!session) {
      await next();
      return;
    }

    const now = new Date();
    const user = await withPermissions(prisma, session.user);
    // An administrator through the GA Chairing Team has to sign in again now and then
    const isTeamRoleOutdated =
      user.isAdmin && !session.user.isAdmin && isLoginTooOldForTeam(user, now);
    if (session.expiresAt.getTime() <= now.getTime() || isTeamRoleOutdated) {
      await prisma.session.deleteMany({ where: { id: session.id } });
      deleteCookie(c, env.SESSION_COOKIE_NAME, hostCookieOptions(env));
      await next();
      return;
    }

    c.set('user', user);
    c.set('session', session);

    if (now.getTime() - session.lastSeenAt.getTime() > SLIDING_REFRESH_THROTTLE_MS) {
      const ttlSeconds = env.SESSION_TTL_DAYS * 24 * 60 * 60;
      const newExpiresAt = new Date(now.getTime() + ttlSeconds * 1000);
      const updated = await prisma.session.updateMany({
        where: { id: session.id },
        data: { lastSeenAt: now, expiresAt: newExpiresAt },
      });
      if (updated.count > 0) {
        setCookie(c, env.SESSION_COOKIE_NAME, rawToken, {
          ...hostCookieOptions(env),
          maxAge: ttlSeconds,
        });
      }
    }

    await next();
  };
}

export const publicRoute = tagPolicyMiddleware('public', async (_c, next) => {
  await next();
});

export const requireAuth = tagPolicyMiddleware('auth', async (c, next) => {
  if (!c.get('user')) {
    throw unauthorized();
  }
  await next();
});

export const requireAdmin = tagPolicyMiddleware('admin', async (c, next) => {
  const user = c.get('user');
  if (!user) {
    throw unauthorized();
  }
  if (!user.isAdmin) {
    throw forbidden('FORBIDDEN', 'Administrator privileges required');
  }
  await next();
});

/** Lets somebody through who has at least one of these permissions, from whichever role. */
export function requirePermission(...anyOf: Permission[]): MiddlewareHandler<AppEnv> {
  return tagPolicyMiddleware('permission', async (c, next) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    if (!anyOf.some((permission) => user.permissions.has(permission))) {
      throw forbidden('FORBIDDEN', 'Your roles do not allow this action');
    }
    await next();
  });
}

/**
 * The same for the voting session in the `id` parameter, where scrutineers and helpers of that
 * session count too. Without arguments, any permission in the session is enough.
 */
export function requireSessionPermission(...anyOf: SessionPermission[]): MiddlewareHandler<AppEnv> {
  return tagPolicyMiddleware('sessionPermission', async (c, next) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    const access = await c.get('deps').prisma.votingSession.findUnique({
      where: { id: c.req.param('id') ?? '' },
      select: SESSION_ACCESS_INCLUDE,
    });
    const mine = sessionPermissionsOf(access ?? { scrutineers: [], helpers: [] }, user);
    const isAllowed =
      anyOf.length === 0 ? mine.size > 0 : anyOf.some((permission) => mine.has(permission));
    if (!isAllowed) {
      throw forbidden('FORBIDDEN', 'Your roles do not allow this action in this voting session');
    }
    await next();
  });
}

/** Opportunities managers, plus the additional managers of this one opportunity. */
export function requireOpportunityEditor(paramName = 'id'): MiddlewareHandler<AppEnv> {
  return tagPolicyMiddleware('opportunityEditor', async (c, next) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    if (user.isBanned) {
      throw forbidden('USER_BANNED', 'Your account is currently restricted from this action');
    }
    if (!user.permissions.has('opportunities.manage')) {
      const opportunityId = c.req.param(paramName) ?? '';
      const manager = await c.get('deps').prisma.opportunityManager.findUnique({
        where: { opportunityId_userId: { opportunityId, userId: user.id } },
      });
      if (!manager) {
        throw forbidden('FORBIDDEN', 'You do not manage this opportunity');
      }
    }
    await next();
  });
}

export const requireNotBanned = tagPolicyMiddleware('notBanned', async (c, next) => {
  const user = c.get('user');
  if (!user) {
    throw unauthorized();
  }
  if (user.isBanned) {
    throw forbidden('USER_BANNED', 'Your account is currently restricted from this action');
  }
  await next();
});

const GUEST_CODE_MAX_FAILURES = 20;
const GUEST_CODE_WINDOW_MS = 5 * 60 * 1000;
const guestCodeFailures = new FixedWindowLimiter(GUEST_CODE_MAX_FAILURES, GUEST_CODE_WINDOW_MS);

async function readGuestCode(c: Context<AppEnv>): Promise<string | null> {
  const direct = c.req.header('x-guest-code') ?? c.req.query('code');
  if (direct) return direct.trim();
  if (c.req.method === 'GET') return null;
  try {
    const body: unknown = await c.req.json();
    if (typeof body === 'object' && body !== null && 'code' in body) {
      return typeof body.code === 'string' ? body.code.trim() : null;
    }
  } catch {
    // Not JSON: treated as a missing code
  }
  return null;
}

/**
 * Resolves a one-time guest code for the session in the `sessionId` path parameter.
 * Only failed attempts count towards the rate limit: a whole plenary can share one IP address, so
 * holders of a valid code must never be locked out by somebody else's typing errors.
 */
export const requireGuestCode = tagPolicyMiddleware('guestCode', async (c, next) => {
  const sessionId = c.req.param('sessionId') ?? '';
  const code = await readGuestCode(c);
  if (!code) {
    throw unauthorized('GUEST_CODE_MISSING', 'Guest voting code is required');
  }
  const ticket = await c.get('deps').prisma.votingTicket.findFirst({
    where: { sessionId, guestCodeHash: sha256Hex(code), isGuest: true },
    select: { id: true },
  });
  if (!ticket) {
    if (!guestCodeFailures.hit(`${getClientIp(c)}|${sessionId}`)) {
      throw tooManyRequests(
        'TOO_MANY_REQUESTS',
        'Too many invalid codes. Please wait a few minutes and try again.',
      );
    }
    throw unauthorized('INVALID_GUEST_CODE', 'Invalid guest voting code');
  }
  c.set('guestTicketId', ticket.id);
  await next();
});
