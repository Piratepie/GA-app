import { type AuthUser, MEMBERSHIP_BADGE_IDS } from '@ga-app/shared';
import type { Context } from 'hono';
import type { AppDeps, AppEnv } from '../../types.js';
import { actorKindOf } from '../activity/index.js';
import { getClientIp } from '../client-ip.js';
import type { AuthenticatedProfile } from './provider.js';
import { completeLogin } from './service.js';
import { setSessionCookie } from './session-service.js';

export function getCallbackUrl({ env }: AppDeps, protocol: 'cas' | 'oauth'): string {
  const origin = env.API_ORIGIN ?? env.APP_ORIGIN;
  return `${origin.replace(/\/+$/, '')}/api/v1/auth/${protocol}/callback`;
}

export function prefersJson(c: Context<AppEnv>): boolean {
  return c.req.header('accept')?.toLowerCase().includes('application/json') ?? false;
}

/** The last step of every way to sign in. */
export async function signIn(
  c: Context<AppEnv>,
  deps: AppDeps,
  profile: AuthenticatedProfile,
): Promise<AuthUser> {
  const login = await completeLogin(deps.prisma, deps.env, profile, {
    ipAddress: getClientIp(c),
    userAgent: c.req.header('user-agent') ?? null,
  });
  await deps.badges.awardIfEligible(login.user.id, ...MEMBERSHIP_BADGE_IDS);
  await recordSignIn(deps, login);
  setSessionCookie(c, login.rawToken, deps.env);
  return login.authUser;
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
