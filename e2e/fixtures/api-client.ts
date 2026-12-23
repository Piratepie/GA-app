import type { APIRequestContext, APIResponse } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import { e2eEnv } from './env.js';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiResult<T = unknown> {
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Record<string, string>;
  readonly setCookieHeaders: string[];
  readonly body: T;
  readonly rawText: string;
}

export interface BinaryResult {
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Record<string, string>;
  readonly buffer: Buffer;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  maxRedirects?: number;
}

export interface MultipartField {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

async function parseResponse<T>(response: APIResponse): Promise<ApiResult<T>> {
  const status = response.status();
  const headers = response.headers();
  const setCookieHeaders = response
    .headersArray()
    .filter((h) => h.name.toLowerCase() === 'set-cookie')
    .map((h) => h.value);
  const rawText = await response.text();
  let body: unknown;
  if (rawText.length > 0) {
    try {
      body = JSON.parse(rawText);
    } catch {
      body = rawText;
    }
  }
  return {
    status,
    ok: status >= 200 && status < 300,
    headers,
    setCookieHeaders,
    body: body as T,
    rawText,
  };
}

export class ApiClient {
  readonly ctx: APIRequestContext;
  readonly baseUrl: string;

  constructor(ctx: APIRequestContext, baseUrl = e2eEnv.apiUrl) {
    this.ctx = ctx;
    this.baseUrl = baseUrl;
  }

  static async create(baseUrl = e2eEnv.apiUrl): Promise<ApiClient> {
    const ctx = await playwrightRequest.newContext({
      baseURL: baseUrl,
      ignoreHTTPSErrors: false,
    });
    return new ApiClient(ctx, baseUrl);
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }

  async get<T = unknown>(path: string, opts?: RequestOptions): Promise<ApiResult<T>> {
    const res = await this.ctx.get(path, {
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    return parseResponse<T>(res);
  }

  async post<T = unknown>(
    path: string,
    data?: unknown,
    opts?: RequestOptions,
  ): Promise<ApiResult<T>> {
    const res = await this.ctx.post(path, {
      data,
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    return parseResponse<T>(res);
  }

  async put<T = unknown>(
    path: string,
    data?: unknown,
    opts?: RequestOptions,
  ): Promise<ApiResult<T>> {
    const res = await this.ctx.put(path, {
      data,
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    return parseResponse<T>(res);
  }

  async patch<T = unknown>(
    path: string,
    data?: unknown,
    opts?: RequestOptions,
  ): Promise<ApiResult<T>> {
    const res = await this.ctx.patch(path, {
      data,
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    return parseResponse<T>(res);
  }

  async delete<T = unknown>(path: string, opts?: RequestOptions): Promise<ApiResult<T>> {
    const res = await this.ctx.delete(path, {
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    return parseResponse<T>(res);
  }

  async uploadMultipart<T = unknown>(
    path: string,
    multipart: Record<string, string | MultipartField>,
    opts?: RequestOptions,
  ): Promise<ApiResult<T>> {
    const res = await this.ctx.post(path, {
      multipart,
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    return parseResponse<T>(res);
  }

  async downloadBinary(path: string, opts?: RequestOptions): Promise<BinaryResult> {
    const res = await this.ctx.get(path, {
      headers: opts?.headers,
      maxRedirects: opts?.maxRedirects,
    });
    const buffer = await res.body();
    return {
      status: res.status(),
      ok: res.status() >= 200 && res.status() < 300,
      headers: res.headers(),
      buffer,
    };
  }

  async extractCookieHeader(): Promise<string> {
    const state = await this.ctx.storageState();
    return state.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  }

  async getSessionCookieValue(): Promise<string | undefined> {
    const state = await this.ctx.storageState();
    return state.cookies.find((c) => c.name === 'ga_session')?.value;
  }
}

export function assertCanonicalError(result: ApiResult<unknown>): ApiErrorBody {
  const body = result.body as Partial<ApiErrorBody> | undefined;
  if (!body || typeof body !== 'object' || !body.error) {
    throw new Error(
      `Expected canonical { error: { code, message } } envelope on HTTP ${result.status}, got: ${result.rawText}`,
    );
  }
  if (typeof body.error.code !== 'string' || body.error.code.length === 0) {
    throw new Error(
      `Expected non-empty error.code on HTTP ${result.status}, got: ${result.rawText}`,
    );
  }
  if (typeof body.error.message !== 'string' || body.error.message.length === 0) {
    throw new Error(
      `Expected non-empty error.message on HTTP ${result.status}, got: ${result.rawText}`,
    );
  }
  return body as ApiErrorBody;
}
