import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalStorageAdapter } from '../../src/core/storage/local-adapter.js';
import { createImageThumbnail } from '../../src/core/storage/thumbnail.js';
import {
  sanitizeOriginalName,
  validateAttachmentFile,
  validateRasterImage,
} from '../../src/core/storage/validation.js';
import { buildAttachmentContentDisposition } from '../../src/features/media/routes.js';

describe('LocalStorageAdapter, validation & inline sharp thumbnailer', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await fsp.rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects path traversal keys and performs atomic put/get/exists/delete', async () => {
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-storage-unit-'));
    tempDirs.push(dir);
    const adapter = new LocalStorageAdapter(dir);

    for (const badKey of ['../etc/passwd', '/etc/passwd', 'a/../../b', 'foo\0bar', 'a\\b']) {
      expect(() => adapter.resolveSafePath(badKey)).toThrow(/Invalid storage key/i);
    }

    const payload = Buffer.from('hello assembly');
    await adapter.put('images/sample.txt', payload);
    expect(await adapter.exists('images/sample.txt')).toBe(true);
    expect((await adapter.getBuffer('images/sample.txt')).toString('utf8')).toBe('hello assembly');

    await adapter.delete('images/sample.txt');
    expect(await adapter.exists('images/sample.txt')).toBe(false);
  });

  it('blocks symlink file and directory escapes outside rootDir on read, write, exists, and delete', async () => {
    const rootDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-storage-root-'));
    const outsideDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-storage-outside-'));
    tempDirs.push(rootDir, outsideDir);

    const outsideSecret = path.join(outsideDir, 'secret.txt');
    await fsp.writeFile(outsideSecret, 'TOP_SECRET_OUTSIDE_DATA');

    await fsp.symlink(outsideSecret, path.join(rootDir, 'escape_link.txt'));
    await fsp.symlink(outsideDir, path.join(rootDir, 'dir_link'));

    const adapter = new LocalStorageAdapter(rootDir);

    await expect(adapter.getBuffer('escape_link.txt')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_STORAGE_KEY',
    });
    await expect(adapter.getStream('escape_link.txt')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_STORAGE_KEY',
    });
    await expect(adapter.exists('escape_link.txt')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_STORAGE_KEY',
    });
    await expect(adapter.delete('escape_link.txt')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_STORAGE_KEY',
    });
    await expect(adapter.put('dir_link/pwned.txt', Buffer.from('pwned'))).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_STORAGE_KEY',
    });

    // Ensure outside directory was NOT written to
    await expect(fsp.access(path.join(outsideDir, 'pwned.txt'))).rejects.toThrow();
  });

  it('rejects SVG images, spoofed PDF magic bytes, and generates 600x400 WebP thumbnails for 1200x800 PNG', async () => {
    const svgBuffer = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    await expect(validateRasterImage(svgBuffer, 'logo.svg')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_FILE_TYPE',
    });

    const fakePdf = Buffer.from('<html><body>Not a PDF</body></html>');
    await expect(validateAttachmentFile(fakePdf, 'application.pdf')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_FILE_TYPE',
    });

    const validPdf = Buffer.from('%PDF-1.4\n%fake-body');
    const pdfMeta = await validateAttachmentFile(validPdf, 'cv.pdf');
    expect(pdfMeta.mimeType).toBe('application/pdf');

    const png1200x800 = await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 4,
        background: { r: 46, g: 49, b: 146, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const imgMeta = await validateRasterImage(png1200x800, 'banner.png');
    expect(imgMeta.mimeType).toBe('image/png');

    const thumb = await createImageThumbnail(png1200x800);
    expect(thumb.mimeType).toBe('image/webp');
    expect(thumb.width).toBe(600);
    expect(thumb.height).toBe(400);

    const decoded = await sharp(thumb.buffer).metadata();
    expect(decoded.format).toBe('webp');
    expect(decoded.width).toBe(600);
    expect(decoded.height).toBe(400);
  });

  it('handles lone UTF-16 surrogates in Content-Disposition and never splits astral emoji during filename truncation', async () => {
    for (const malformed of ['bad\uD800name.pdf', 'bad\uDC00name.pdf']) {
      const header = buildAttachmentContentDisposition(malformed);
      expect(header).toBe(
        'attachment; filename="bad_name.pdf"; filename*=UTF-8\'\'bad%EF%BF%BDname.pdf',
      );
    }

    const emojiAtBoundary = `${'a'.repeat(199)}😀`;
    const sanitized = sanitizeOriginalName(emojiAtBoundary);
    expect(sanitized.isWellFormed()).toBe(true);
    expect(sanitized).toBe(emojiAtBoundary);
    expect(Array.from(sanitized)).toHaveLength(200);

    const truncatedEmojiBoundary = sanitizeOriginalName(`${emojiAtBoundary}extra`);
    expect(truncatedEmojiBoundary.isWellFormed()).toBe(true);
    expect(truncatedEmojiBoundary).toBe(emojiAtBoundary);
    expect(Array.from(truncatedEmojiBoundary)).toHaveLength(200);

    const png1x1 = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 4,
        background: { r: 0, g: 174, b: 239, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const validated = await validateRasterImage(png1x1, emojiAtBoundary);
    expect(validated.originalName.isWellFormed()).toBe(true);
    expect(validated.originalName).toBe(emojiAtBoundary);
  });
});
