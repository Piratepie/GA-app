import type { MediaFileDto, MediaKind } from '@ga-app/shared';
import { createId } from '@paralleldrive/cuid2';
import { forbidden, notFound } from '../../core/errors.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import {
  createImageThumbnail,
  type StorageAdapter,
  validateAttachmentFile,
  validateRasterImage,
} from '../../core/storage/index.js';
import type { MediaFile } from '../../generated/prisma/client.js';
import type { MediaRepository } from './repository.js';

function toMediaDto(media: MediaFile): MediaFileDto {
  const isImage = media.kind === 'IMAGE';
  return {
    id: media.id,
    kind: media.kind as MediaKind,
    originalName: media.originalName,
    mimeType: media.mimeType,
    extension: media.extension,
    sizeBytes: media.sizeBytes,
    url: isImage ? `/api/v1/media/images/${media.id}` : `/api/v1/media/attachments/${media.id}`,
    thumbnailUrl:
      isImage && media.thumbnailKey ? `/api/v1/media/images/${media.id}?thumb=true` : null,
    createdAt: media.createdAt.toISOString(),
  };
}

const PUBLIC_UPLOADERS = ['dashboard.manage', 'topics.manage', 'opportunities.create'] as const;

export class MediaService {
  constructor(
    private readonly repo: MediaRepository,
    private readonly storage: StorageAdapter,
  ) {}

  async uploadImage(
    buffer: Buffer,
    originalName: string,
    ownerUserId: string,
  ): Promise<MediaFileDto> {
    const validated = await validateRasterImage(buffer, originalName);
    const thumbnail = await createImageThumbnail(buffer);

    const id = createId();
    const storageKey = `images/${id}.${validated.extension}`;
    const thumbnailKey = `thumbnails/${id}.${thumbnail.extension}`;

    await this.storage.put(storageKey, buffer, { contentType: validated.mimeType });
    try {
      await this.storage.put(thumbnailKey, thumbnail.buffer, { contentType: thumbnail.mimeType });
      const created = await this.repo.create({
        id,
        kind: 'IMAGE',
        originalName: validated.originalName,
        mimeType: validated.mimeType,
        extension: validated.extension,
        sizeBytes: validated.sizeBytes,
        storageKey,
        thumbnailKey,
        ownerUserId,
      });
      return toMediaDto(created);
    } catch (err) {
      await this.storage.delete(storageKey).catch(() => undefined);
      await this.storage.delete(thumbnailKey).catch(() => undefined);
      throw err;
    }
  }

  async getImageFile(
    id: string,
    useThumbnail: boolean,
  ): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
    const media = await this.repo.findImageById(id);
    if (!media) {
      throw notFound('MEDIA_NOT_FOUND', 'Image not found');
    }
    if (useThumbnail && media.thumbnailKey) {
      const buffer = await this.storage.getBuffer(media.thumbnailKey);
      return { buffer, mimeType: 'image/webp', originalName: `${media.id}.webp` };
    }
    const buffer = await this.storage.getBuffer(media.storageKey);
    return { buffer, mimeType: media.mimeType, originalName: media.originalName };
  }

  async uploadAttachment(
    buffer: Buffer,
    originalName: string,
    kind: 'PUBLIC_ATTACHMENT' | 'PRIVATE_ATTACHMENT',
    user: CurrentUser,
  ): Promise<MediaFileDto> {
    if (
      kind === 'PUBLIC_ATTACHMENT' &&
      !PUBLIC_UPLOADERS.some((permission) => user.permissions.has(permission)) &&
      !(!user.isBanned && (await this.repo.managesAnOpportunity(user.id)))
    ) {
      throw forbidden('FORBIDDEN', 'Manager privileges required to upload public attachments');
    }

    const validated = await validateAttachmentFile(buffer, originalName);
    const id = createId();
    const safeUserSeg = user.id.replace(/[^a-z0-9_-]/gi, '_');
    const storageKey =
      kind === 'PUBLIC_ATTACHMENT'
        ? `attachments/public/${id}.${validated.extension}`
        : `attachments/private/${safeUserSeg}/${id}.${validated.extension}`;

    await this.storage.put(storageKey, buffer, { contentType: validated.mimeType });
    try {
      const created = await this.repo.create({
        id,
        kind,
        originalName: validated.originalName,
        mimeType: validated.mimeType,
        extension: validated.extension,
        sizeBytes: validated.sizeBytes,
        storageKey,
        thumbnailKey: null,
        ownerUserId: user.id,
      });
      return toMediaDto(created);
    } catch (err) {
      await this.storage.delete(storageKey).catch(() => undefined);
      throw err;
    }
  }

  async getAttachmentFile(
    id: string,
    user: CurrentUser,
  ): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
    const media = await this.repo.findAttachmentById(id);
    if (!media) {
      throw notFound('MEDIA_NOT_FOUND', 'Attachment not found');
    }

    if (media.kind === 'PRIVATE_ATTACHMENT') {
      const isAuthorized =
        user.isAdmin ||
        media.ownerUserId === user.id ||
        (!user.isBanned && (await this.repo.isUserOpportunityManagerForMedia(media.id, user.id))) ||
        (user.permissions.has('opportunities.manage') &&
          (await this.repo.belongsToApplication(media.id))) ||
        (user.permissions.has('delegations.manage') &&
          (await this.repo.belongsToDelegation(media.id)));

      if (!isAuthorized) {
        throw forbidden('FORBIDDEN', 'You are not authorized to access this private attachment');
      }
    }

    const buffer = await this.storage.getBuffer(media.storageKey);
    return {
      buffer,
      mimeType: media.mimeType,
      originalName: media.originalName,
    };
  }
}
