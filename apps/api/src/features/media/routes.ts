import { ApiErrorSchema, MediaFileSchema } from '@ga-app/shared';
import { OpenAPIHono, z } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { badRequest, tooManyRequests, unauthorized } from '../../core/errors.js';
import { buildAttachmentContentDisposition } from '../../core/http.js';
import {
  defineRoute,
  publicRoute,
  requireAuth,
  requireNotBanned,
  requirePermission,
} from '../../core/permissions/index.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import type { AppDeps, AppEnv } from '../../types.js';
import { MediaRepository } from './repository.js';
import { MediaService } from './service.js';

const IdParamSchema = z.object({ id: z.string().min(1) });
const MAX_MULTIPART_BODY_BYTES = 55 * 1024 * 1024;
const MAX_ATTACHMENT_UPLOADS = 60;
const ATTACHMENT_UPLOAD_WINDOW_MS = 15 * 60_000;

const uploadBodyLimit = bodyLimit({
  maxSize: MAX_MULTIPART_BODY_BYTES,
  onError: (c) =>
    c.json(
      {
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'Upload payload exceeds maximum allowed size',
        },
      },
      413,
    ),
});

export function createMediaRoutes(deps: AppDeps): OpenAPIHono<AppEnv> {
  const router = new OpenAPIHono<AppEnv>();
  const service = new MediaService(new MediaRepository(deps.prisma), deps.storage);
  const attachmentUploads = new FixedWindowLimiter(
    MAX_ATTACHMENT_UPLOADS,
    ATTACHMENT_UPLOAD_WINDOW_MS,
  );

  const uploadImageRoute = defineRoute({
    method: 'post',
    path: '/images',
    tags: ['Media'],
    policy: requirePermission('news.manage', 'calendar.manage', 'topics.manage', 'badges.manage'),
    middleware: [uploadBodyLimit],
    responses: {
      201: {
        description: 'Uploaded raster image with synchronous 600x600 WebP thumbnail',
        content: { 'application/json': { schema: MediaFileSchema } },
      },
      400: {
        description: 'Invalid image',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      413: {
        description: 'File too large',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(uploadImageRoute, async (c) => {
    const user = c.get('user');
    if (!user) throw unauthorized();

    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) {
      throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const media = await service.uploadImage(buffer, file.name, user.id);
    return c.json(media, 201);
  });

  const getImageRoute = defineRoute({
    method: 'get',
    path: '/images/{id}',
    tags: ['Media'],
    policy: publicRoute,
    request: { params: IdParamSchema },
    responses: {
      200: { description: 'Binary image stream (or 600x600 WebP thumbnail when ?thumb=true)' },
      404: {
        description: 'Image not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(getImageRoute, async (c) => {
    const { id } = c.req.valid('param');
    const useThumb = c.req.query('thumb') === 'true';
    const file = await service.getImageFile(id, useThumb);
    return new Response(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        'Content-Type': file.mimeType,
        'Content-Length': String(file.buffer.byteLength),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  });

  const uploadAttachmentRoute = defineRoute({
    method: 'post',
    path: '/attachments',
    tags: ['Media'],
    policy: requireNotBanned,
    middleware: [uploadBodyLimit],
    responses: {
      201: {
        description: 'Uploaded public or private attachment',
        content: { 'application/json': { schema: MediaFileSchema } },
      },
      400: {
        description: 'Invalid attachment',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      403: {
        description: 'Forbidden',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      413: {
        description: 'File too large',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      429: {
        description: 'Too many uploads',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(uploadAttachmentRoute, async (c) => {
    const user = c.get('user');
    if (!user) throw unauthorized();
    if (!attachmentUploads.hit(user.id)) {
      throw tooManyRequests(
        'TOO_MANY_UPLOADS',
        'You are uploading files too fast. Try again later.',
      );
    }

    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) {
      throw badRequest('FILE_REQUIRED', 'Multipart form field "file" is required');
    }

    const rawKind = typeof body.kind === 'string' ? body.kind : 'PRIVATE_ATTACHMENT';
    if (rawKind !== 'PUBLIC_ATTACHMENT' && rawKind !== 'PRIVATE_ATTACHMENT') {
      throw badRequest(
        'INVALID_ATTACHMENT_KIND',
        'Attachment kind must be PUBLIC_ATTACHMENT or PRIVATE_ATTACHMENT',
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const media = await service.uploadAttachment(buffer, file.name, rawKind, user);
    return c.json(media, 201);
  });

  const getAttachmentRoute = defineRoute({
    method: 'get',
    path: '/attachments/{id}',
    tags: ['Media'],
    policy: requireAuth,
    request: { params: IdParamSchema },
    responses: {
      200: { description: 'Binary attachment download stream' },
      403: {
        description: 'Forbidden',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
      404: {
        description: 'Not found',
        content: { 'application/json': { schema: ApiErrorSchema } },
      },
    },
  });

  router.openapi(getAttachmentRoute, async (c) => {
    const user = c.get('user');
    if (!user) throw unauthorized();

    const { id } = c.req.valid('param');
    const file = await service.getAttachmentFile(id, user);
    return new Response(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        'Content-Type': file.mimeType,
        'Content-Length': String(file.buffer.byteLength),
        'Content-Disposition': buildAttachmentContentDisposition(file.originalName),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  });

  return router;
}
