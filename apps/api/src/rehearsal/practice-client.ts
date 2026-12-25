import { ApiErrorSchema } from '@ga-app/shared';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { createSession } from '../core/auth/session-service.js';
import { AppError } from '../core/errors.js';
import { formatHostCookieName } from '../core/permissions/index.js';
import type { AppDeps } from '../types.js';

/** Marks the sign-ins of the app itself, so that they do not count as a person who takes part. */
export const PRACTICE_CLIENT_AGENT = 'practice-client';

export type PracticeRequest = (path: string, init: RequestInit) => Response | Promise<Response>;

export type PracticeCall = <T = unknown>(
  method: string,
  path: string,
  body?: unknown,
) => Promise<T>;

/**
 * Lets a practice person use the practice GA through its ordinary API. They go through the same
 * rules as everybody else, so this code does not have to know how a vote is counted.
 */
export async function asPerson<T>(
  deps: AppDeps,
  request: PracticeRequest,
  personId: string,
  fn: (call: PracticeCall) => Promise<T>,
): Promise<T> {
  const { session, rawToken } = await createSession(
    deps.prisma,
    personId,
    { userAgent: PRACTICE_CLIENT_AGENT },
    1,
  );
  const cookieName = formatHostCookieName(deps.env.SESSION_COOKIE_NAME, deps.env);
  const call: PracticeCall = async <R>(method: string, path: string, body?: unknown) => {
    const response = await request(`/api/v1${path}`, {
      method,
      headers: {
        Cookie: `${cookieName}=${rawToken}`,
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw toAppError(response.status, await response.json());
    return (response.status === 204 ? null : await response.json()) as R;
  };
  try {
    return await fn(call);
  } finally {
    await deps.prisma.session.deleteMany({ where: { id: session.id } });
  }
}

function toAppError(status: number, answer: unknown): AppError {
  const { error } = ApiErrorSchema.parse(answer);
  return new AppError(status as ContentfulStatusCode, error.code, error.message);
}
