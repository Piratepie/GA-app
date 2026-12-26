import {
  PERMISSIONS,
  type Permission,
  RoleMappingSchema,
  resolveAppRoles,
  SESSION_PERMISSIONS,
  type SessionPermission,
  sessionPart,
  toPermissionSet,
} from '@ga-app/shared';
import type { Prisma, PrismaClient, User } from '../../generated/prisma/client.js';
import { isAdminThroughTeam } from './administrators.js';

/** The signed-in user, with everything they may do across the whole app. */
export type CurrentUser = User & { permissions: ReadonlySet<Permission> };

/**
 * Adds up the permissions of a user, fresh on every request. Bans take away what roles give, so
 * that somebody who has a role through ESN Accounts can be stopped here as well.
 */
export async function withPermissions(prisma: PrismaClient, user: User): Promise<CurrentUser> {
  const config =
    user.isAdmin || user.roles.length === 0
      ? null
      : await prisma.appConfiguration.findUnique({
          where: { id: 1 },
          select: { gaCtAreAdministrators: true, roleMapping: true },
        });
  if (user.isAdmin || isAdminThroughTeam(user, config)) {
    return { ...user, isAdmin: true, permissions: new Set(PERMISSIONS) };
  }

  const names: string[] = [];
  if (!user.isBanned) {
    if (user.isDashboardManager) names.push('dashboard.manage');
    if (user.isOpportunitiesManager) names.push('opportunities.manage');
    const roles = await prisma.permissionRole.findMany({
      where: { OR: [{ members: { some: { userId: user.id } } }, { esnRoles: { isEmpty: false } }] },
      select: {
        permissions: true,
        esnRoles: true,
        members: { where: { userId: user.id }, select: { userId: true } },
      },
    });
    const mapping = RoleMappingSchema.safeParse(config?.roleMapping).data;
    const esnRoles: readonly string[] = resolveAppRoles(user.roles, mapping);
    for (const role of roles) {
      if (role.members.length > 0 || role.esnRoles.some((name) => esnRoles.includes(name))) {
        names.push(...role.permissions);
      }
    }
  }
  return { ...user, permissions: toPermissionSet(names) };
}

type Actor = Pick<CurrentUser, 'id' | 'isAdmin' | 'isBanned' | 'permissions'>;

/** What has to be loaded with a voting session to know who may do what in it. */
export const SESSION_ACCESS_INCLUDE = {
  scrutineers: { orderBy: { userId: 'asc' } },
  helpers: {
    orderBy: [{ userId: 'asc' }, { roleId: 'asc' }],
    include: { role: { select: { name: true, permissions: true } } },
  },
} satisfies Prisma.VotingSessionInclude;

export type SessionAccess = Pick<
  Prisma.VotingSessionGetPayload<{ include: typeof SESSION_ACCESS_INCLUDE }>,
  'scrutineers' | 'helpers'
>;

/** What somebody may do in one voting session. Empty for ordinary members, voters included. */
export function sessionPermissionsOf(
  access: SessionAccess,
  actor: Actor,
): ReadonlySet<SessionPermission> {
  if (
    actor.isAdmin ||
    (!actor.isBanned && access.scrutineers.some((entry) => entry.userId === actor.id))
  ) {
    return new Set(SESSION_PERMISSIONS);
  }
  const roles = actor.isBanned
    ? []
    : access.helpers.filter((helper) => helper.userId === actor.id).map((helper) => helper.role);
  const here = toPermissionSet(roles.flatMap((role) => role.permissions));
  return new Set([...sessionPart(actor.permissions), ...sessionPart(here)]);
}
