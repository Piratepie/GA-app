import type { SavePermissionRoleInput } from '@ga-app/shared';
import { ensureUserStubs } from '../../core/db/users.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

const ROLE_INCLUDE = {
  members: {
    orderBy: { userId: 'asc' },
    include: { user: { select: { id: true, firstName: true, lastName: true } } },
  },
} satisfies Prisma.PermissionRoleInclude;

export type RoleRow = Prisma.PermissionRoleGetPayload<{ include: typeof ROLE_INCLUDE }>;

export class RolesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(): Promise<RoleRow[]> {
    return this.prisma.permissionRole.findMany({
      include: ROLE_INCLUDE,
      orderBy: { name: 'asc' },
    });
  }

  /** `null` when another role already has this name. */
  async save(id: string | null, input: SavePermissionRoleInput): Promise<RoleRow | null> {
    const { members, ...fields } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        await ensureUserStubs(tx, members);
        const role = id
          ? await tx.permissionRole.update({ where: { id }, data: fields })
          : await tx.permissionRole.create({ data: fields });
        await tx.permissionRoleMember.deleteMany({ where: { roleId: role.id } });
        await tx.permissionRoleMember.createMany({
          data: members.map((userId) => ({ roleId: role.id, userId })),
        });
        return tx.permissionRole.findUniqueOrThrow({
          where: { id: role.id },
          include: ROLE_INCLUDE,
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return null;
      throw err;
    }
  }

  async exists(id: string): Promise<boolean> {
    return (await this.prisma.permissionRole.count({ where: { id } })) > 0;
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.permissionRole.deleteMany({ where: { id } })).count > 0;
  }
}
