import { z } from 'zod';

export const MediaKindSchema = z.enum(['IMAGE', 'PUBLIC_ATTACHMENT', 'PRIVATE_ATTACHMENT']);
export type MediaKind = z.infer<typeof MediaKindSchema>;

export const MediaFileSchema = z.object({
  id: z.string().min(1),
  kind: MediaKindSchema,
  originalName: z.string(),
  mimeType: z.string(),
  extension: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  url: z.string(),
  thumbnailUrl: z.string().nullable(),
  createdAt: z.string(),
});

export type MediaFileDto = z.infer<typeof MediaFileSchema>;
