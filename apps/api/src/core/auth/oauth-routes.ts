import { ApiErrorSchema, sanitizeReturnTo } from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import type { AppDeps, AppEnv } from '../../types.js';
import { AppError } from '../errors.js';
import { defineRoute, isSecureCookieEnv, publicRoute } from '../permissions/index.js';
import { matchOAuthAccount } from './oauth-account.js';
import type { OAuthProvider } from './oauth-provider.js';
import type { AuthenticatedProfile } from './provider.js';
import { getCallbackUrl, prefersJson, signIn } from './sign-in.js';

const COOKIE_NAME = 'ga_oauth';

const PendingLoginSchema = z.object({
  state: z.string().min(1),
  codeVerifier: z.string().min(1),
  returnTo: z.string(),
});

type PendingLogin = z.infer<typeof PendingLoginSchema>;

/**
 * Kept in the browser instead of the database, because most of these are used once within a minute.
 * With HTTPS the name gets the prefix __Host-, so that another site on the same domain cannot set it.
 */
function cookieOptions(deps: AppDeps): CookieOptions {
  const common = { httpOnly: true, sameSite: 'Lax', path: '/' } as const;
  return isSecureCookieEnv(deps.env) ? { ...common, secure: true, prefix: 'host' } : common;
}

/** Works once: whatever happens next, the same answer of ESN Accounts cannot be used again. */
function takePendingLogin(c: Context<AppEnv>, deps: AppDeps): PendingLogin | null {
  const raw = isSecureCookieEnv(deps.env)
    ? getCookie(c, COOKIE_NAME, 'host')
    : getCookie(c, COOKIE_NAME);
  if (!raw) return null;
  deleteCookie(c, COOKIE_NAME, cookieOptions(deps));
  try {
    return PendingLoginSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Only registered when OAUTH_CLIENT_ID and OAUTH_CLIENT_SECRET are filled in. */
export function createOAuthRoutes(deps: AppDeps, provider: OAuthProvider): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();

  const loginRoute = defineRoute({
    method: 'get',
    path: '/login',
    tags: ['Auth'],
    policy: publicRoute,
    responses: {
      302: { description: 'Redirects the browser to the OAuth login of ESN Accounts' },
    },
  });

  router.openapi(loginRoute, (c) => {
    const { url, attempt } = provider.startLogin(getCallbackUrl(deps, 'oauth'));
    const pending: PendingLogin = {
      ...attempt,
      returnTo: sanitizeReturnTo(c.req.query('returnTo')),
    };
    setCookie(c, COOKIE_NAME, JSON.stringify(pending), { ...cookieOptions(deps), maxAge: 600 });
    return c.redirect(url, 302);
  });

  const errorResponse = (description: string) => ({
    description,
    content: { 'application/json': { schema: ApiErrorSchema } },
  });

  const callbackRoute = defineRoute({
    method: 'get',
    path: '/callback',
    tags: ['Auth'],
    policy: publicRoute,
    responses: {
      302: { description: 'Sets session cookie and redirects to application' },
      401: errorResponse('The login was not completed'),
      403: errorResponse('This person may not sign in, or not in this way'),
      502: errorResponse('ESN Accounts is unreachable or gave an unexpected answer'),
    },
  });

  router.openapi(callbackRoute, async (c) => {
    const appOrigin = deps.env.APP_ORIGIN.replace(/\/+$/, '');
    const pending = takePendingLogin(c, deps);
    let profile: AuthenticatedProfile | undefined;

    try {
      const identity = await provider.finishLogin(
        new URL(c.req.url).searchParams,
        pending,
        getCallbackUrl(deps, 'oauth'),
      );
      profile = await matchOAuthAccount(deps.prisma, identity);
      await signIn(c, deps, profile);
      return c.redirect(`${appOrigin}${sanitizeReturnTo(pending?.returnTo)}`, 302);
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      // "Your country may not sign in" would be wrong when we do not know their country
      const isOriginUnknown =
        err.code === 'LOGIN_RESTRICTED' && !profile?.country && !profile?.section;
      const code = isOriginUnknown ? 'OAUTH_ORIGIN_UNKNOWN' : err.code;
      // Whoever installs the app needs the reason; the person only sees what they can do about it
      deps.logger.warn({ code, reason: err.message }, 'OAuth login failed');
      if (prefersJson(c)) {
        return c.json({ error: { code, message: err.message } }, err.status as 401 | 403 | 502);
      }
      return c.redirect(`${appOrigin}/auth?error=${encodeURIComponent(code)}`, 302);
    }
  });

  return router;
}
