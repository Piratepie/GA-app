import { type ExpectedAttachment, ExpectedAttachmentSchema } from '@ga-app/shared';
import type { Prisma } from '../generated/prisma/client.js';

/** The documents that a call asks for, as stored with the call. */
export function parseExpectedAttachments(stored: Prisma.JsonValue): ExpectedAttachment[] {
  const parsed = ExpectedAttachmentSchema.array().safeParse(stored);
  return (parsed.data ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * A document may only go into a Q&A topic when the call says so now, and also said so when the
 * applicant handed it in. So changing the call never makes a private document public.
 */
export function mayBecomePublic(
  file: { expectedAttachmentName: string; isPublic: boolean },
  expected: readonly ExpectedAttachment[],
): boolean {
  return (
    file.isPublic &&
    expected.some(({ name, isPublic }) => isPublic && name === file.expectedAttachmentName)
  );
}
