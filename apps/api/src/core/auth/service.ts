import {
  type AuthUser,
  ESN_DEFAULT_ROLE_MAP,
  formatUserOrigin,
  type RoleMapping,
  RoleMappingSchema,
  resolveAppRoles,
  type UsersOriginDisplay,
} from '@ga-app/shared';
import type { Env } from '../../env.js';
import type { AppConfiguration, PrismaClient, User } from '../../generated/prisma/client.js';
import {
  buildDefaultAppConfigurationRow,
  ensureAppConfiguration,
} from '../db/app-configuration.js';
import { mayRepresent } from '../delegations.js';
import { forbidden } from '../errors.js';
import { isAdminThroughTeam } from '../permissions/administrators.js';
import { type CurrentUser, withPermissions } from '../permissions/effective.js';
import type { AuthenticatedProfile } from './provider.js';
import { createSession } from './session-service.js';

export { buildDefaultAppConfigurationRow, ensureAppConfiguration };

export function parseRoleMapping(raw: unknown): RoleMapping {
  const parsed = RoleMappingSchema.safeParse(raw);
  return parsed.success ? parsed.data : ESN_DEFAULT_ROLE_MAP;
}

export function toAuthUserDto(
  user: CurrentUser,
  config: Pick<AppConfiguration, 'usersOriginDisplay' | 'roleMapping'>,
): AuthUser {
  const roleMap = parseRoleMapping(config.roleMapping);
  const originDisplay = config.usersOriginDisplay as UsersOriginDisplay;
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    roles: user.roles,
    appRoles: resolveAppRoles(user.roles, roleMap),
    sectionCode: user.sectionCode,
    section: user.section,
    country: user.country,
    origin: formatUserOrigin({ country: user.country, section: user.section }, originDisplay),
    avatarUrl: user.avatarUrl,
    isAdmin: user.isAdmin,
    isDashboardManager: user.isDashboardManager,
    isOpportunitiesManager: user.isOpportunitiesManager,
    isBanned: user.isBanned,
    permissions: [...user.permissions],
    emailNotificationsEnabled: user.emailNotificationsEnabled,
    preferredLocale: user.preferredLocale,
  };
}

/** Refuses people from countries and sections that the administrators did not choose. */
export function checkMayLogIn(
  config: Pick<AppConfiguration, 'allowedCountries' | 'allowedSections'>,
  person: Pick<User, 'country' | 'section' | 'sectionCode'>,
): void {
  if (config.allowedCountries.length > 0) {
    const countryMatch = config.allowedCountries.some(
      (allowed) => allowed.trim().toLowerCase() === person.country.trim().toLowerCase(),
    );
    if (!countryMatch) {
      throw forbidden(
        'LOGIN_RESTRICTED',
        'Your ESN country is not permitted to sign in to this instance.',
      );
    }
  }

  if (config.allowedSections.length > 0) {
    const sectionMatch = config.allowedSections.some((allowed) => {
      const norm = allowed.trim().toLowerCase();
      return (
        norm === person.section.trim().toLowerCase() ||
        norm === person.sectionCode.trim().toLowerCase()
      );
    });
    if (!sectionMatch) {
      throw forbidden(
        'LOGIN_RESTRICTED',
        'Your ESN section is not permitted to sign in to this instance.',
      );
    }
  }
}

export async function completeLogin(
  prisma: PrismaClient,
  env: Env,
  profile: AuthenticatedProfile,
  meta: { ipAddress?: string | null; userAgent?: string | null },
): Promise<{ user: User; authUser: AuthUser; rawToken: string; becameAdmin: boolean }> {
  const config = await ensureAppConfiguration(prisma);
  const existingUser = await prisma.user.findUnique({ where: { id: profile.userId } });

  const isBootstrapAdmin = Boolean(
    env.BOOTSTRAP_ADMIN && profile.userId === env.BOOTSTRAP_ADMIN.toLowerCase(),
  );
  const willBeAdmin =
    isBootstrapAdmin ||
    Boolean(existingUser?.isAdmin) ||
    isAdminThroughTeam({ roles: profile.roles, isBanned: existingUser?.isBanned ?? false }, config);

  if (!willBeAdmin) {
    // Also when they may not sign in below: other devices must not keep the rights of an old role
    await prisma.user.updateMany({
      where: { id: profile.userId },
      data: { roles: profile.roles },
    });
    checkMayLogIn(config, profile);
  }

  const now = new Date();
  const user = await prisma.user.upsert({
    where: { id: profile.userId },
    create: {
      id: profile.userId,
      ...(profile.oauthSubject ? { oauthSubject: profile.oauthSubject } : {}),
      email: profile.email,
      firstName: profile.firstName,
      lastName: profile.lastName,
      roles: profile.roles,
      sectionCode: profile.sectionCode,
      section: profile.section,
      country: profile.country,
      avatarUrl: profile.avatarUrl,
      isAdmin: isBootstrapAdmin,
      lastLoginAt: now,
    },
    update: {
      ...(profile.oauthSubject ? { oauthSubject: profile.oauthSubject } : {}),
      email: profile.email,
      firstName: profile.firstName,
      lastName: profile.lastName,
      roles: profile.roles,
      sectionCode: profile.sectionCode,
      section: profile.section,
      country: profile.country,
      avatarUrl: profile.avatarUrl,
      ...(isBootstrapAdmin ? { isAdmin: true } : {}),
      lastLoginAt: now,
    },
  });

  // Auto-match pending non-guest voting seats by email (case-insensitive). Not a seat that they
  // may not have (Statutes 19.1b and 38.8): it stays without a holder, and the voter list says so.
  if (profile.email.trim().length > 0) {
    const maySitInAssembly = mayRepresent(profile.roles, parseRoleMapping(config.roleMapping));
    await prisma.$executeRaw`
      UPDATE "voting_tickets" t
      SET "holder_user_id" = ${user.id}
      WHERE "holder_user_id" IS NULL
        AND "is_guest" = false
        AND "holder_email" IS NOT NULL
        AND LOWER("holder_email") = LOWER(${profile.email.trim()})
        AND NOT EXISTS (
          SELECT 1 FROM "voting_scrutineers" s
          WHERE s."session_id" = t."session_id" AND s."user_id" = ${user.id}
        )
        AND (${maySitInAssembly} OR EXISTS (
          SELECT 1 FROM "voting_sessions" v
          WHERE v."id" = t."session_id" AND v."event_id" IS NULL
        ))
    `;
  }

  const { rawToken } = await createSession(prisma, user.id, meta, env.SESSION_TTL_DAYS);

  return {
    user,
    authUser: toAuthUserDto(await withPermissions(prisma, user), config),
    rawToken,
    becameAdmin: isBootstrapAdmin && !existingUser?.isAdmin,
  };
}
