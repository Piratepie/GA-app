import { type Permission, RoleMappingSchema, resolveAppRoles } from '@ga-app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { findAdministrators } from './administrators.js';

/** Ids of everybody who has one of these permissions, in the same way as `withPermissions` works. */
export async function findPeopleWith(
  prisma: PrismaClient,
  permissions: Permission[],
): Promise<string[]> {
  const [administrators, roles, config, people] = await Promise.all([
    findAdministrators(prisma),
    prisma.permissionRole.findMany({
      where: { permissions: { hasSome: permissions } },
      select: { esnRoles: true, members: { select: { userId: true } } },
    }),
    prisma.appConfiguration.findUnique({ where: { id: 1 }, select: { roleMapping: true } }),
    prisma.user.findMany({ where: { isBanned: false }, select: { id: true, roles: true } }),
  ]);
  const mapping = RoleMappingSchema.safeParse(config?.roleMapping).data;
  const esnRoles = new Set(roles.flatMap((role) => role.esnRoles));
  const members = new Set([
    ...administrators,
    ...roles.flatMap((role) => role.members.map(({ userId }) => userId)),
  ]);
  return people
    .filter(
      ({ id, roles: names }) =>
        members.has(id) || resolveAppRoles(names, mapping).some((role) => esnRoles.has(role)),
    )
    .map(({ id }) => id);
}
