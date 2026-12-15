import type { CategoryColor } from '@ga-app/shared';
import type { Category, PrismaClient } from '../../generated/prisma/client.js';

export class CategoriesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(includeArchived: boolean): Promise<Category[]> {
    const rows = await this.prisma.category.findMany({
      where: includeArchived ? undefined : { archivedAt: null },
      orderBy: { name: 'asc' },
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  async findById(id: string): Promise<Category | null> {
    return this.prisma.category.findUnique({ where: { id } });
  }

  async create(data: { name: string; color: CategoryColor }): Promise<Category> {
    return this.prisma.category.create({ data });
  }

  async update(id: string, data: { name: string; color: CategoryColor }): Promise<Category> {
    return this.prisma.category.update({ where: { id }, data });
  }

  async setArchivedAt(id: string, archivedAt: Date | null): Promise<Category> {
    return this.prisma.category.update({ where: { id }, data: { archivedAt } });
  }

  async countReferencingTopics(id: string): Promise<number> {
    return this.prisma.topic.count({ where: { categoryId: id } });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.category.delete({ where: { id } });
  }
}
