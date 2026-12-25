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

  async managesAnOpportunity(userId: string): Promise<boolean> {
    return (await this.prisma.opportunityManager.count({ where: { userId } })) > 0;
  }

  async belongsToApplication(mediaFileId: string): Promise<boolean> {
    return (await this.prisma.applicationAttachment.count({ where: { mediaFileId } })) > 0;
  }

  async belongsToDelegation(mediaFileId: string): Promise<boolean> {
    return (await this.prisma.delegation.count({ where: { documentId: mediaFileId } })) > 0;
  }

  async isUserOpportunityManagerForMedia(mediaFileId: string, userId: string): Promise<boolean> {
    const count = await this.prisma.applicationAttachment.count({
      where: {
        mediaFileId,
        application: { opportunity: { managers: { some: { userId } } } },
      },
    });
    return count > 0;
  }
}
