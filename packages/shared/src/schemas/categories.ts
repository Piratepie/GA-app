import { z } from 'zod';
import { CATEGORY_COLORS } from '../constants/index.js';

export const CategoryColorSchema = z.enum(CATEGORY_COLORS);

export const CategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: CategoryColorSchema,
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type CategoryDto = z.infer<typeof CategorySchema>;

export const CategoriesListResponseSchema = z.object({
  categories: z.array(CategorySchema),
});

export const CreateCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(100),
  color: CategoryColorSchema,
});

export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = CreateCategorySchema;
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;
