import type { SaveRegionInput } from '@ga-app/shared';
import { ensureUserStubs } from '../../core/db/users.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';

const INCLUDE = {
  organisations: { select: { id: true }, orderBy: { name: 'asc' } },
  coordinators: {
    orderBy: { userId: 'asc' },
    include: { user: { select: { id: true, firstName: true, lastName: true } } },
  },
} satisfies Prisma.RegionInclude;

export type RegionRow = Prisma.RegionGetPayload<{ include: typeof INCLUDE }>;

export class RegionsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(): Promise<RegionRow[]> {
    return this.prisma.region.findMany({ include: INCLUDE, orderBy: { name: 'asc' } });
  }

  /** Undefined when somebody else changed or deleted the region in the meantime. */
  save(id: string | null, input: SaveRegionInput): Promise<RegionRow | undefined> {
    const { name, organisationIds, coordinatorIds } = input;
    return this.prisma.$transaction(async (tx) => {
      const [region] = id
        ? await tx.region.updateManyAndReturn({
            where: { id, updatedAt: input.updatedAt ?? undefined },
            data: { name },
          })
        : [await tx.region.create({ data: { name } })];
      if (!region) return undefined;
      const regionId = region.id;
      await tx.region.updateMany({
        where: { id: { not: regionId }, organisations: { some: { id: { in: organisationIds } } } },
        data: { updatedAt: new Date() },
      });
      await tx.nationalOrganisation.updateMany({
        where: { regionId, id: { notIn: organisationIds } },
        data: { regionId: null },
      });
      await tx.nationalOrganisation.updateMany({
        where: { id: { in: organisationIds } },
        data: { regionId },
      });
      await ensureUserStubs(tx, coordinatorIds);
      await tx.regionCoordinator.deleteMany({ where: { regionId } });
      await tx.regionCoordinator.createMany({
        data: coordinatorIds.map((userId) => ({ regionId, userId })),
      });
      return tx.region.findUniqueOrThrow({ where: { id: regionId }, include: INCLUDE });
    });
  }

  async exists(id: string): Promise<boolean> {
    return (await this.prisma.region.count({ where: { id } })) > 0;
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.region.deleteMany({ where: { id } })).count > 0;
  }
}
