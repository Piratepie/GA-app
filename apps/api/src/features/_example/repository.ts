import type { PrismaClient } from '../../generated/prisma/client.js';

export class ExampleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async countCategories(): Promise<number> {
    return this.prisma.category.count({ where: { archivedAt: null } });
  }
}
