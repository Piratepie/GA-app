import { z } from 'zod';

export const LegalDocumentSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  /** Set when the text is on another website or in a file elsewhere. */
  url: z.string().nullable(),
  isPublished: z.boolean(),
  updatedAt: z.string(),
});
export type LegalDocumentSummaryDto = z.infer<typeof LegalDocumentSummarySchema>;

export const LegalDocumentSchema = LegalDocumentSummarySchema.extend({
  /** Sanitised HTML. */
  content: z.string(),
});
export type LegalDocumentDto = z.infer<typeof LegalDocumentSchema>;

export const LegalDocumentsResponseSchema = z.object({
  documents: z.array(LegalDocumentSummarySchema),
});
export type LegalDocumentsDto = z.infer<typeof LegalDocumentsResponseSchema>;

export const SaveLegalDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().max(200_000).default(''),
  /** With an address, the content is not kept. */
  url: z
    .url({ protocol: /^https?$/ })
    .max(2_000)
    .nullable()
    .default(null),
  isPublished: z.boolean(),
});
export type SaveLegalDocumentInput = z.infer<typeof SaveLegalDocumentSchema>;

export const SwapLegalDocumentsSchema = z.object({ otherDocumentId: z.string().min(1) });
