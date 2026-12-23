import { createSessionCookie } from '@ga-app/test-utils';
import type { TestAppBundle } from './test-app.js';

export interface ApiResult<T> {
  status: number;
  body: T;
}

/** Minimal JSON client that calls the app as one signed-in user (or as nobody). */
export interface ApiClient {
  <T = Record<string, unknown>>(
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ): Promise<ApiResult<T>>;
  cookie: string | null;
}

export async function apiAs(bundle: TestAppBundle, userId: string | null): Promise<ApiClient> {
  const cookie = userId
    ? (await createSessionCookie(bundle.prismaHandle.pool, userId)).cookieHeader
    : null;
  const call = async <T>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<ApiResult<T>> => {
    const isForm = body instanceof FormData;
    const res = await bundle.app.request(`/api/v1${path}`, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      ...(body ? { body: isForm ? body : JSON.stringify(body) } : {}),
    });
    const isJson = res.headers.get('content-type')?.includes('application/json');
    return { status: res.status, body: (isJson ? await res.json() : null) as T };
  };
  return Object.assign(call, { cookie });
}
