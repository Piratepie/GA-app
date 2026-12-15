import crypto from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Env } from '../../env.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { AppEnv } from '../../types.js';
import { forbidden, unauthorized } from '../errors.js';
import { tagPolicyMiddleware } from './policies.js';

export const SESSION_COOKIE_NAME = 'ga_session';
const SLIDING_REFRESH_THROTTLE_MS = 60 * 60 * 1000;

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function isSecureCookieEnv(env: Env): boolean {
  return env.NODE_ENV === 'production' || env.APP_ORIGIN.startsWith('https://');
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

    const rawToken = getCookie(c, SESSION_COOKIE_NAME);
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
    if (session.expiresAt.getTime() <= now.getTime()) {
      await prisma.session.deleteMany({ where: { id: session.id } });
      deleteCookie(c, SESSION_COOKIE_NAME, {
        path: '/',
        secure: isSecureCookieEnv(env),
        httpOnly: true,
        sameSite: 'Lax',
      });
      await next();
      return;
    }

    c.set('user', session.user);
    c.set('session', session);

    if (now.getTime() - session.lastSeenAt.getTime() > SLIDING_REFRESH_THROTTLE_MS) {
      const ttlSeconds = env.SESSION_TTL_DAYS * 24 * 60 * 60;
      const newExpiresAt = new Date(now.getTime() + ttlSeconds * 1000);
      const updated = await prisma.session.updateMany({
        where: { id: session.id },
        data: { lastSeenAt: now, expiresAt: newExpiresAt },
      });
      if (updated.count > 0) {
        setCookie(c, SESSION_COOKIE_NAME, rawToken, {
          httpOnly: true,
          sameSite: 'Lax',
          path: '/',
          secure: isSecureCookieEnv(env),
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

export const requireDashboardManager = tagPolicyMiddleware('dashboardManager', async (c, next) => {
  const user = c.get('user');
  if (!user) {
    throw unauthorized();
  }
  if (!user.isAdmin && !user.isDashboardManager) {
    throw forbidden('FORBIDDEN', 'Dashboard manager privileges required');
  }
  await next();
});

export const requireOpportunitiesManager = tagPolicyMiddleware(
  'opportunitiesManager',
  async (c, next) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    if (!user.isAdmin && !user.isOpportunitiesManager) {
      throw forbidden('FORBIDDEN', 'Opportunities manager privileges required');
    }
    await next();
  },
);

export function requireSessionManager(paramName = 'id'): MiddlewareHandler<AppEnv> {
  return tagPolicyMiddleware('sessionManager', async (c, next) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    if (user.isAdmin) {
      await next();
      return;
    }
    const sessionId = c.req.param(paramName);
    if (!sessionId) {
      throw forbidden('FORBIDDEN', 'Voting session manager privileges required');
    }
    const scrutineer = await c.get('deps').prisma.votingScrutineer.findUnique({
      where: { sessionId_userId: { sessionId, userId: user.id } },
    });
    if (!scrutineer) {
      throw forbidden('FORBIDDEN', 'Voting session manager privileges required');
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

export const requireGuestCode = tagPolicyMiddleware('guestCode', async (c, next) => {
  const rawCode = c.req.header('x-guest-code') ?? c.req.query('code');
  if (!rawCode) {
    throw unauthorized('GUEST_CODE_MISSING', 'Guest voting code is required');
  }
  const hash = sha256Hex(rawCode.trim());
  const sessionId = c.req.param('id');
  const ticket = await c.get('deps').prisma.votingTicket.findFirst({
    where: {
      guestCodeHash: hash,
      isGuest: true,
      ...(sessionId ? { sessionId } : {}),
    },
    select: { id: true },
  });
  if (!ticket) {
    throw unauthorized('INVALID_GUEST_CODE', 'Invalid guest voting code');
  }
  c.set('guestTicketId', ticket.id);
  await next();
});
