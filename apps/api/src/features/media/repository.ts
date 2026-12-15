import type { MediaFile, MediaKind, PrismaClient } from '../../generated/prisma/client.js';

export interface CreateMediaFileRecord {
  id: string;
  kind: MediaKind;
  originalName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  storageKey: string;
  thumbnailKey: string | null;
  ownerUserId: string | null;
}

export class MediaRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: CreateMediaFileRecord): Promise<MediaFile> {
    return this.prisma.mediaFile.create({ data });
  }

  async findImageById(id: string): Promise<MediaFile | null> {
    return this.prisma.mediaFile.findFirst({
      where: { id, kind: 'IMAGE' },
    });
  }

  async findAttachmentById(id: string): Promise<MediaFile | null> {
    return this.prisma.mediaFile.findFirst({
      where: {
        id,
        kind: { in: ['PUBLIC_ATTACHMENT', 'PRIVATE_ATTACHMENT'] },
      },
    });
  }

  async isUserOpportunityManagerForMedia(mediaFileId: string, userId: string): Promise<boolean> {
    const attachment = await this.prisma.applicationAttachment.findFirst({
      where: { mediaFileId },
      select: {
        application: {
          select: {
            opportunity: {
              select: {
                managers: {
                  where: { userId },
                  select: { userId: true },
                },
              },
            },
          },
        },
      },
    });
    return (attachment?.application.opportunity.managers.length ?? 0) > 0;
  }
}
