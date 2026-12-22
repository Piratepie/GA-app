import { z } from 'zod';

export const AttachmentLinkSchema = z.object({
  mediaFileId: z.string(),
  label: z.string(),
  url: z.string(),
  extension: z.string(),
  sizeBytes: z.number().int(),
});
export type AttachmentLinkDto = z.infer<typeof AttachmentLinkSchema>;

export const AttachmentInputSchema = z.object({
  mediaFileId: z.string().min(1),
  label: z.string().trim().min(1).max(200),
});
export type AttachmentInput = z.infer<typeof AttachmentInputSchema>;
