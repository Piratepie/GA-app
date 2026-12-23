import type { AttachmentInput, AttachmentLinkDto } from '@ga-app/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { badRequest } from './errors.js';

/** Public files linked to a topic or an opportunity. */

export const ATTACHMENT_INCLUDE = {
  mediaFile: { select: { extension: true, sizeBytes: true } },
} as const;

interface AttachmentRow {
  mediaFileId: string;
  label: string;
  mediaFile: { extension: string; sizeBytes: number };
}

export function toAttachmentDto(attachment: AttachmentRow): AttachmentLinkDto {
  return {
    mediaFileId: attachment.mediaFileId,
    label: attachment.label,
    url: `/api/v1/media/attachments/${attachment.mediaFileId}`,
    extension: attachment.mediaFile.extension,
    sizeBytes: attachment.mediaFile.sizeBytes,
  };
}

export async function assertPublicAttachments(
  prisma: PrismaClient,
  attachments: readonly AttachmentInput[],
): Promise<void> {
  const ids = [...new Set(attachments.map((attachment) => attachment.mediaFileId))];
  const found = await prisma.mediaFile.count({
    where: { id: { in: ids }, kind: 'PUBLIC_ATTACHMENT' },
  });
  if (ids.length !== attachments.length || found !== ids.length) {
    throw badRequest('INVALID_ATTACHMENT', 'Every attachment must be a different public file');
  }
}

export function buildAttachments(attachments: readonly AttachmentInput[]) {
  return attachments.map(({ mediaFileId, label }, sortOrder) => ({
    mediaFile: { connect: { id: mediaFileId } },
    label,
    sortOrder,
  })) satisfies Prisma.TopicAttachmentCreateWithoutTopicInput[];
}
