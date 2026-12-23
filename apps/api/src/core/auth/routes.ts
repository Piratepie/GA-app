import {
  ApiErrorSchema,
  AuthProvidersSchema,
  AuthUserSchema,
  DevLoginRequestSchema,
  MEMBERSHIP_BADGE_IDS,
  UsersListResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { isDevAuthEnabled } from '../../env.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { actorKindOf } from '../activity/index.js';
import { getClientIp } from '../client-ip.js';
import { AppError, unauthorized } from '../errors.js';
import { defineRoute, isSecureCookieEnv, publicRoute, requireAuth } from '../permissions/index.js';
import { completeLogin, ensureAppConfiguration, toAuthUserDto } from './service.js';
import {
  clearSessionCookie,
  RETURN_TO_COOKIE_NAME,
  sanitizeReturnTo,
  setSessionCookie,
} from './session-service.js';

function getCallbackServiceUrl(deps: AppDeps): string {
  const origin = deps.env.API_ORIGIN ?? deps.env.APP_ORIGIN;
  return `${origin.replace(/\/+$/, '')}/api/v1/auth/cas/callback`;
}

function prefersJson(acceptHeader: string | undefined): boolean {
  if (!acceptHeader) return false;
  return acceptHeader.toLowerCase().includes('application/json');
}

/** Only for people who can do more than an ordinary member: there is no reason to follow others. */
async function recordSignIn(
  { activity }: AppDeps,
  { authUser, becameAdmin }: Awaited<ReturnType<typeof completeLogin>>,
): Promise<void> {
  const actorKind = actorKindOf({
    isAdmin: authUser.isAdmin,
    permissions: { size: authUser.permissions.length },
  });
  if (becameAdmin) {
    await activity.record({
      action: 'account.becameAdmin',
      actorKind: 'SYSTEM',
      details: { people: [authUser.id] },
    });
  }
  if (actorKind !== 'MEMBER') {
    await activity.record({ action: 'account.signedIn', actorKind, actorId: authUser.id });
  }
}

export function createAuthRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  const providersRoute = defineRoute({
    method: 'get',
    path: '/providers',
    tags: ['Auth'],
    policy: publicRoute,
    responses: {
      200: {
        description: 'Available authentication providers',
        content: { 'application/json': { schema: AuthProvidersSchema } },
      },
    },
  });

  router.openapi(providersRoute, (c) => {
    return c.json(
      {
        casEnabled: true,
        devEnabled: isDevAuthEnabled(deps.env),
        casLoginUrl: '/api/v1/auth/cas/login',
      },
      200,
    );
  });

  const casLoginRoute = defineRoute({
    method: 'get',
    path: '/cas/login',
    tags: ['Auth'],
    policy: publicRoute,
    responses: {
      302: { description: 'Redirects browser to CAS login page' },
    },
  });

  router.openapi(casLoginRoute, (c) => {
    const returnTo = sanitizeReturnTo(c.req.query('returnTo'));
    setCookie(c, RETURN_TO_COOKIE_NAME, returnTo, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      secure: isSecureCookieEnv(deps.env),
      maxAge: 600,
    });
    const serviceUrl = getCallbackServiceUrl(deps);
    return c.redirect(deps.casProvider.getLoginUrl(serviceUrl), 302);
  });

  const casCallbackRoute = defineRoute({
    method: 'get',
    path: '/cas/callback',
    tags: ['Auth'],
    policy: publicRoute,
    responses: {
      302: { description: 'Sets session cookie and redirects to application' },
      401: {
        description: 'CAS ticket validation failed',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      403: {
        description: 'User country or section is restricted from signing in',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(casCallbackRoute, async (c) => {
    const url = new URL(c.req.url);
    const serviceUrl = getCallbackServiceUrl(deps);
    const accept = c.req.header('accept');
    const appOrigin = deps.env.APP_ORIGIN.replace(/\/+$/, '');
    const returnTo = sanitizeReturnTo(
      getCookie(c, RETURN_TO_COOKIE_NAME) ?? c.req.query('returnTo'),
    );

    deleteCookie(c, RETURN_TO_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      secure: isSecureCookieEnv(deps.env),
    });

    try {
      const profile = await deps.casProvider.validateCallback(url.searchParams, serviceUrl);
      const login = await completeLogin(deps.prisma, deps.env, profile, {
        ipAddress: getClientIp(c),
        userAgent: c.req.header('user-agent') ?? null,
      });

      await deps.badges.awardIfEligible(login.user.id, ...MEMBERSHIP_BADGE_IDS);
      await recordSignIn(deps, login);
      setSessionCookie(c, login.rawToken, deps.env);
      return c.redirect(`${appOrigin}${returnTo}`, 302);
    } catch (err) {
      if (err instanceof AppError) {
        if (prefersJson(accept)) {
          return c.json(
            { error: { code: err.code, message: err.message } },
            err.status as 401 | 403,
          );
        }
        const errorCode =
          err.code === 'LOGIN_RESTRICTED'
            ? 'LOGIN_RESTRICTED'
            : err.code === 'CAS_UNAVAILABLE'
              ? 'CAS_UNAVAILABLE'
              : 'CAS_VALIDATION_FAILED';
        return c.redirect(`${appOrigin}/auth?error=${encodeURIComponent(errorCode)}`, 302);
      }
      throw err;
    }
  });

  const meRoute = defineRoute({
    method: 'get',
    path: '/me',
    tags: ['Auth'],
    policy: requireAuth,
    responses: {
      200: {
        description: 'Currently authenticated user with live DB permissions',
        content: { 'application/json': { schema: AuthUserSchema } },
      },
      401: {
        description: 'Unauthenticated',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(meRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      throw unauthorized();
    }
    const config = await ensureAppConfiguration(deps.prisma);
    return c.json(toAuthUserDto(user, config), 200);
  });

  const currentRoute = defineRoute({
    method: 'get',
    path: '/session',
    tags: ['Auth'],
    policy: publicRoute,
    responses: {
      200: {
        description: 'The signed-in user, or null for a visitor',
        content: {
          'application/json': { schema: z.object({ user: AuthUserSchema.nullable() }) },
        },
      },
    },
  });

  // The web app starts with this. Being a visitor is no error, so unlike /me it never answers 401.
  router.openapi(currentRoute, async (c) => {
    const user = c.get('user');
    if (!user) return c.json({ user: null }, 200);
    const config = await ensureAppConfiguration(deps.prisma);
    return c.json({ user: toAuthUserDto(user, config) }, 200);
  });

  const logoutRoute = defineRoute({
    method: 'post',
    path: '/logout',
    tags: ['Auth'],
    policy: requireAuth,
    responses: {
      204: { description: 'Session revoked and cookie cleared' },
    },
  });

  router.openapi(logoutRoute, async (c) => {
    const session = c.get('session');
    if (session) {
      await deps.prisma.session.deleteMany({ where: { id: session.id } });
    }
    clearSessionCookie(c, deps.env);
    return c.body(null, 204);
  });

  if (isDevAuthEnabled(deps.env) && deps.devProvider) {
    const devProvider = deps.devProvider;

    const devUsersRoute = defineRoute({
      method: 'get',
      path: '/dev/users',
      tags: ['Auth (Dev)'],
      policy: publicRoute,
      responses: {
        200: {
          description: 'Seeded users available for development login',
          content: { 'application/json': { schema: UsersListResponseSchema } },
        },
      },
    });

    router.openapi(devUsersRoute, async (c) => {
      const users = await devProvider.listSeedUsers(deps.prisma);
      return c.json({ users }, 200);
    });

    const devLoginRoute = defineRoute({
      method: 'post',
      path: '/dev/login',
      tags: ['Auth (Dev)'],
      policy: publicRoute,
      request: {
        body: {
          required: true,
          content: { 'application/json': { schema: DevLoginRequestSchema } },
        },
      },
      responses: {
        200: {
          description: 'Authenticated development user',
          content: { 'application/json': { schema: AuthUserSchema } },
        },
        403: {
          description: 'Restricted by allowedCountries or allowedSections',
          content: { 'application/json': { schema: ApiErrorSchema } },
        },
        404: {
          description: 'Development user not found',
          content: { 'application/json': { schema: ApiErrorSchema } },
        },
      },
    });

    router.openapi(devLoginRoute, async (c) => {
      const { userId } = c.req.valid('json');
      const profile = await devProvider.resolveUserProfile(deps.prisma, userId);
      const login = await completeLogin(deps.prisma, deps.env, profile, {
        ipAddress: getClientIp(c),
        userAgent: c.req.header('user-agent') ?? null,
      });
      await deps.badges.awardIfEligible(login.user.id, ...MEMBERSHIP_BADGE_IDS);
      await recordSignIn(deps, login);
      setSessionCookie(c, login.rawToken, deps.env);
      return c.json(login.authUser, 200);
    });
  }

  return router;
}
