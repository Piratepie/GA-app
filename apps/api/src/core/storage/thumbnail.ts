import { THUMBNAIL_MAX_PX } from '@ga-app/shared';
import sharp from 'sharp';

export interface GeneratedThumbnail {
  buffer: Buffer;
  mimeType: 'image/webp';
  extension: 'webp';
  width: number;
  height: number;
}

/**
 * Synchronous inline 600x600 fit:'inside' WebP thumbnailer using sharp.
 */
export async function createImageThumbnail(input: Buffer): Promise<GeneratedThumbnail> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize(THUMBNAIL_MAX_PX, THUMBNAIL_MAX_PX, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    mimeType: 'image/webp',
    extension: 'webp',
    width: info.width,
    height: info.height,
  };
}
