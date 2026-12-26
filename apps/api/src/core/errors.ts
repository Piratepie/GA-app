import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Logger } from 'pino';
import { ZodError, z } from 'zod';
import { loggablePath } from './loggable-path.js';

export class AppError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: ContentfulStatusCode, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(code: string, message: string, details?: unknown): AppError {
  return new AppError(400, code, message, details);
}

export function unauthorized(code = 'UNAUTHORIZED', message = 'Authentication required'): AppError {
  return new AppError(401, code, message);
}

export function forbidden(code = 'FORBIDDEN', message = 'Insufficient permissions'): AppError {
  return new AppError(403, code, message);
}

export function notFound(code = 'NOT_FOUND', message = 'Resource not found'): AppError {
  return new AppError(404, code, message);
}

export function conflict(code: string, message: string, details?: unknown): AppError {
  return new AppError(409, code, message, details);
}

export function payloadTooLarge(
  code = 'FILE_TOO_LARGE',
  message = 'File exceeds 50 MB limit',
): AppError {
  return new AppError(413, code, message);
}

export function tooManyRequests(code = 'RATE_LIMITED', message = 'Too many requests'): AppError {
  return new AppError(429, code, message);
}

export function badGateway(code: string, message: string): AppError {
  return new AppError(502, code, message);
}

interface PrismaKnownErrorLike {
  code?: unknown;
  name?: unknown;
}

function getPrismaErrorCode(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null;
  const candidate = err as PrismaKnownErrorLike;
  if (typeof candidate.code === 'string' && /^P\d{4}$/.test(candidate.code)) {
    return candidate.code;
  }
  return null;
}

export function handleAppError(err: unknown, c: Context, logger: Logger): Response {
  if (err instanceof AppError) {
    return c.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      err.status,
    );
  }

  if (err instanceof ZodError) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: z.flattenError(err),
        },
      },
      400,
    );
  }

  const prismaCode = getPrismaErrorCode(err);
  if (prismaCode === 'P2002') {
    return c.json({ error: { code: 'CONFLICT', message: 'Resource already exists' } }, 409);
  }
  if (prismaCode === 'P2003') {
    return c.json(
      { error: { code: 'CONFLICT', message: 'Resource is referenced by another record' } },
      409,
    );
  }
  if (prismaCode === 'P2025') {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } }, 404);
  }

  logger.error(
    {
      reqId: c.get('reqId'),
      method: c.req.method,
      path: loggablePath(c.req.path),
      err,
    },
    'Unhandled error',
  );

  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } }, 500);
}
