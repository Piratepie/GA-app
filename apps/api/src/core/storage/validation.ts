import path from 'node:path';
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  ALLOWED_IMAGE_EXTENSIONS,
  MAX_UPLOAD_SIZE_BYTES,
} from '@ga-app/shared';
import sharp, { type Metadata } from 'sharp';
import { badRequest, payloadTooLarge } from '../errors.js';

export interface ValidatedFile {
  originalName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
}

const IMAGE_FORMAT_TO_MIME: Record<string, { mimeType: string; extension: string }> = {
  png: { mimeType: 'image/png', extension: 'png' },
  jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
  webp: { mimeType: 'image/webp', extension: 'webp' },
  gif: { mimeType: 'image/gif', extension: 'gif' },
};

const ATTACHMENT_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

export function sanitizeOriginalName(name: string): string {
  const base = path
    .basename(name)
    .replace(/[\r\n\0]/g, '')
    .trim();
  const truncated = Array.from(base.toWellFormed()).slice(0, 200).join('');
  return truncated.length > 0 ? truncated : 'upload';
}

function getExtension(name: string): string {
  const ext = path.extname(name).replace(/^\./, '').toLowerCase();
  return ext;
}

function startsWithBytes(buffer: Buffer, signature: readonly number[]): boolean {
  if (buffer.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (buffer[i] !== signature[i]) return false;
  }
  return true;
}

export async function validateRasterImage(
  buffer: Buffer,
  originalName: string,
): Promise<ValidatedFile> {
  if (buffer.length === 0) {
    throw badRequest('EMPTY_FILE', 'Uploaded image is empty');
  }
  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    throw payloadTooLarge('FILE_TOO_LARGE', 'File exceeds maximum size of 50 MB');
  }

  const safeName = sanitizeOriginalName(originalName);
  const ext = getExtension(safeName);
  if (ext && !(ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    throw badRequest(
      'INVALID_FILE_TYPE',
      'Only raster images (PNG, JPEG, WebP, GIF) are permitted',
    );
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw badRequest('INVALID_FILE_TYPE', 'File is not a valid raster image');
  }

  const format = metadata.format ? IMAGE_FORMAT_TO_MIME[metadata.format] : undefined;
  if (!format) {
    throw badRequest(
      'INVALID_FILE_TYPE',
      'Only raster images (PNG, JPEG, WebP, GIF) are permitted',
    );
  }

  return {
    originalName: safeName,
    extension: format.extension,
    mimeType: format.mimeType,
    sizeBytes: buffer.length,
  };
}

export async function validateAttachmentFile(
  buffer: Buffer,
  originalName: string,
): Promise<ValidatedFile> {
  if (buffer.length === 0) {
    throw badRequest('EMPTY_FILE', 'Uploaded attachment is empty');
  }
  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    throw payloadTooLarge('FILE_TOO_LARGE', 'File exceeds maximum size of 50 MB');
  }

  const safeName = sanitizeOriginalName(originalName);
  const ext = getExtension(safeName);
  if (!ext || !(ALLOWED_ATTACHMENT_EXTENSIONS as readonly string[]).includes(ext)) {
    throw badRequest(
      'INVALID_FILE_TYPE',
      'Unsupported attachment file type. Allowed: images, PDF, DOC/DOCX, XLS/XLSX, CSV.',
    );
  }

  if ((ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    return validateRasterImage(buffer, safeName);
  }

  if (ext === 'pdf') {
    if (!startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      throw badRequest('INVALID_FILE_TYPE', 'File content does not match PDF signature');
    }
  } else if (ext === 'docx' || ext === 'xlsx') {
    if (!startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04])) {
      throw badRequest(
        'INVALID_FILE_TYPE',
        'File content does not match Office Open XML signature',
      );
    }
  } else if (ext === 'doc' || ext === 'xls') {
    if (!startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0])) {
      throw badRequest('INVALID_FILE_TYPE', 'File content does not match legacy Office signature');
    }
  } else if (ext === 'csv') {
    if (buffer.includes(0x00)) {
      throw badRequest('INVALID_FILE_TYPE', 'CSV file contains invalid binary null bytes');
    }
  }

  return {
    originalName: safeName,
    extension: ext,
    mimeType: ATTACHMENT_MIME_BY_EXT[ext] ?? 'application/octet-stream',
    sizeBytes: buffer.length,
  };
}
