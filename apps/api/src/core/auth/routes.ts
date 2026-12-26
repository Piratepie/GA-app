import crypto from 'node:crypto';
import {
  ApiErrorSchema,
  AuthProvidersSchema,
  AuthUserSchema,
  DevLoginRequestSchema,
  UsersListResponseSchema,
} from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import type { Env } from '../../env.js';
import { isDevAuthEnabled } from '../../env.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { AppError, unauthorized } from '../errors.js';
import {
  defineRoute,
  getHostCookie,
  hostCookieOptions,
  publicRoute,
  requireAuth,
} from '../permissions/index.js';
import { createOAuthRoutes } from './oauth-routes.js';
import { ensureAppConfiguration, toAuthUserDto } from './service.js';
import { clearSessionCookie, RETURN_TO_COOKIE_NAME, sanitizeReturnTo } from './session-service.js';
import { getCallbackUrl, prefersJson, signIn } from './sign-in.js';

/** One for each tab in which somebody started to sign in, the newest last. */
const PendingCasLoginsSchema = z.array(
  z.object({ nonce: z.string().min(1), returnTo: z.string() }),
);
type PendingCasLogins = z.infer<typeof PendingCasLoginsSchema>;
const MAX_PENDING_LOGINS = 5;

function readPendingLogins(c: Context<AppEnv>, env: Env): PendingCasLogins {
  try {
    return PendingCasLoginsSchema.parse(
      JSON.parse(getHostCookie(c, RETURN_TO_COOKIE_NAME, env) ?? '[]'),
    );
  } catch {
    return [];
  }
}

function writePendingLogins(c: Context<AppEnv>, env: Env, logins: PendingCasLogins): void {
  if (logins.length === 0) {
    deleteCookie(c, RETURN_TO_COOKIE_NAME, hostCookieOptions(env));
    return;
  }
  setCookie(c, RETURN_TO_COOKIE_NAME, JSON.stringify(logins.slice(-MAX_PENDING_LOGINS)), {
    ...hostCookieOptions(env),
    maxAge: 600,
  });
}

/** Works once, and leaves the sign-ins of other tabs alone. */
function takePendingLogin(c: Context<AppEnv>, env: Env, nonce: string | null) {
  const logins = readPendingLogins(c, env);
  const found = logins.find((login) => login.nonce === nonce);
  if (found) {
    writePendingLogins(
      c,
      env,
      logins.filter((login) => login !== found),
    );
  }
  return found;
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
        oauthEnabled: deps.oauthProvider !== null,
        devEnabled: isDevAuthEnabled(deps.env),
        casLoginUrl: '/api/v1/auth/cas/login',
      },
      200,
    );
  });

  if (deps.oauthProvider) {
    router.route('/oauth', createOAuthRoutes(deps, deps.oauthProvider));
  }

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
    const nonce = crypto.randomBytes(32).toString('base64url');
    writePendingLogins(c, deps.env, [...readPendingLogins(c, deps.env), { nonce, returnTo }]);
    const serviceUrl = new URL(getCallbackUrl(deps, 'cas'));
    serviceUrl.searchParams.set('nonce', nonce);
    return c.redirect(deps.casProvider.getLoginUrl(serviceUrl.toString()), 302);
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
    const appOrigin = deps.env.APP_ORIGIN.replace(/\/+$/, '');
    const pending = takePendingLogin(c, deps.env, url.searchParams.get('nonce'));

    try {
      if (!pending) {
        throw unauthorized('CAS_VALIDATION_FAILED', 'The login was not started in this browser');
      }
      const returnTo = sanitizeReturnTo(pending.returnTo);
      const serviceUrl = new URL(getCallbackUrl(deps, 'cas'));
      serviceUrl.searchParams.set('nonce', pending.nonce);
      const profile = await deps.casProvider.validateCallback(
        url.searchParams,
        serviceUrl.toString(),
      );
      await signIn(c, deps, profile);
      return c.redirect(`${appOrigin}${returnTo}`, 302);
    } catch (err) {
      if (err instanceof AppError) {
        if (prefersJson(c)) {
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
      deps.realtime.evictSession(session.id);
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
      return c.json(await signIn(c, deps, profile), 200);
    });
  }

  return router;
}
