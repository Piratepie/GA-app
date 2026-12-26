import type { MediaFileDto } from '@ga-app/shared';
import { apiUrl, withBasePath, withoutBasePath } from './basePath';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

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

export async function apiUploadImage(file: File): Promise<MediaFileDto> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<MediaFileDto>('/media/images', {
    method: 'POST',
    body: form,
  });
}

export async function apiUploadAttachment(
  file: File,
  kind: 'PUBLIC_ATTACHMENT' | 'PRIVATE_ATTACHMENT',
): Promise<MediaFileDto> {
  const form = new FormData();
  form.append('file', file);
  form.append('kind', kind);
  return apiFetch<MediaFileDto>('/media/attachments', { method: 'POST', body: form });
}
