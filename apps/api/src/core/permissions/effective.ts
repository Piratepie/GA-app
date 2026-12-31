import {
  PERMISSIONS,
  type Permission,
  RoleMappingSchema,
  resolveAppRoles,
  toPermissionSet,
} from '@ga-app/shared';
import type { Prisma, PrismaClient, User } from '../../generated/prisma/client.js';
import { isAdminThroughTeam } from './administrators.js';

/** The signed-in user, with everything they may do across the whole app. */
export type CurrentUser = User & { isBanned: boolean; permissions: ReadonlySet<Permission> };

/**
 * Adds up the permissions of a user, fresh on every request. Bans take away what roles give, so
 * that somebody who has a role through ESN Accounts can be stopped here as well.
 */
export async function withPermissions(
  prisma: PrismaClient | Prisma.TransactionClient,
  user: User,
): Promise<CurrentUser> {
  const isBanned = user.bannedAt !== null;
  const config =
    user.isAdmin || user.roles.length === 0
      ? null
      : await prisma.appConfiguration.findUnique({
          where: { id: 1 },
          select: { gaCtAreAdministrators: true, roleMapping: true },
        });
  if (user.isAdmin || isAdminThroughTeam(user, config)) {
    return { ...user, isAdmin: true, isBanned, permissions: new Set(PERMISSIONS) };
  }

  const names: string[] = [];
  if (!isBanned) {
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
  return { ...user, isBanned, permissions: toPermissionSet(names) };
}
