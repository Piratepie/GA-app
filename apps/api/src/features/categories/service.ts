import type {
  CategoryColor,
  CategoryDto,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@ga-app/shared';
import { conflict, notFound } from '../../core/errors.js';
import type { Category } from '../../generated/prisma/client.js';
import type { CategoriesRepository } from './repository.js';

function toCategoryDto(cat: Category): CategoryDto {
  return {
    id: cat.id,
    name: cat.name,
    color: cat.color as CategoryColor,
    archivedAt: cat.archivedAt ? cat.archivedAt.toISOString() : null,
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  };
}

export class CategoriesService {
  constructor(private readonly repo: CategoriesRepository) {}

  async list(includeArchived: boolean): Promise<CategoryDto[]> {
    const rows = await this.repo.list(includeArchived);
    return rows.map(toCategoryDto);
  }

  async getById(id: string): Promise<CategoryDto> {
    const cat = await this.repo.findById(id);
    if (!cat) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }
    return toCategoryDto(cat);
  }

  async create(input: CreateCategoryInput): Promise<CategoryDto> {
    const created = await this.repo.create({ name: input.name.trim(), color: input.color });
    return toCategoryDto(created);
  }

  async update(id: string, input: UpdateCategoryInput): Promise<CategoryDto> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }
    const updated = await this.repo.update(id, { name: input.name.trim(), color: input.color });
    return toCategoryDto(updated);
  }

  async archive(id: string): Promise<CategoryDto> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }
    const updated = await this.repo.setArchivedAt(id, existing.archivedAt ?? new Date());
    return toCategoryDto(updated);
  }

  async unarchive(id: string): Promise<CategoryDto> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }
    const updated = await this.repo.setArchivedAt(id, null);
    return toCategoryDto(updated);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }
    const refCount = await this.repo.countReferencingTopics(id);
    if (refCount > 0) {
      throw conflict(
        'CATEGORY_IN_USE',
        'Cannot delete category because it is referenced by one or more topics. Archive it instead.',
      );
    }
    await this.repo.delete(id);
  }
}
