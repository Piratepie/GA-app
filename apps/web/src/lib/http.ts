import { ApiError } from './apiError';
import { apiUrl, withBasePath, withoutBasePath } from './basePath';

interface RawErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

function buildUrl(path: string): string {
  if (path.startsWith('/api/') || path === '/health') {
    return path;
  }
  return apiUrl(path.startsWith('/') ? path : `/${path}`);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const res = await fetch(buildUrl(path), {
    ...init,
    ...(typeof init.body === 'string' ? { body: withoutBasePath(init.body) } : {}),
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let code = 'HTTP_ERROR';
    let message = `Request failed with status ${res.status}`;
    let details: unknown;

    try {
      const payload = (await res.json()) as RawErrorPayload;
      if (payload.error?.code) code = payload.error.code;
      if (payload.error?.message) message = payload.error.message;
      details = payload.error?.details;
    } catch {
      // Response body was not JSON
    }

    throw new ApiError(res.status, code, message, details);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return JSON.parse(withBasePath(await res.text())) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: 'GET' });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'POST',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: 'DELETE' });
}

/** The path with its filters. What is empty is left out. */
export function withQuery(path: string, filters: Record<string, string | null | undefined>) {
  const filled = Object.entries(filters).filter((entry): entry is [string, string] => !!entry[1]);
  return filled.length > 0 ? `${path}?${new URLSearchParams(filled)}` : path;
}
