import { e2eEnv } from './env.js';

export interface SseFrame {
  readonly event: string;
  readonly id?: string;
  readonly rawData: string;
  readonly data: unknown;
  readonly receivedAtMs: number;
}

export class SseClient {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly frames: SseFrame[] = [];
  private readonly controller: AbortController;
  private readonly waiters: Array<{
    predicate: (frame: SseFrame) => boolean;
    resolve: (frame: SseFrame) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];
  private closed = false;

  private constructor(
    status: number,
    headers: Record<string, string>,
    controller: AbortController,
    body: ReadableStream<Uint8Array> | null,
  ) {
    this.status = status;
    this.headers = headers;
    this.controller = controller;
    if (status === 200 && body) {
      void this.consumeStream(body);
    }
  }

  static async open(path: string, cookieHeader?: string): Promise<SseClient> {
    const controller = new AbortController();
    const url = path.startsWith('http') ? path : `${e2eEnv.apiUrl}${path}`;
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
    };
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key.toLowerCase()] = value;
    });
    if (response.status !== 200) {
      await response.text().catch(() => '');
      return new SseClient(response.status, responseHeaders, controller, null);
    }
    return new SseClient(response.status, responseHeaders, controller, response.body);
  }

  private async consumeStream(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (!this.closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');

        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const rawBlock = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          this.parseBlock(rawBlock);
          boundary = buffer.indexOf('\n\n');
        }
      }
    } catch {
      // Aborted or stream closed cleanly
    } finally {
      reader.releaseLock();
      if (!this.closed) {
        this.closed = true;
        this.rejectPendingWaiters('SSE stream ended prematurely before expected event arrived');
      }
    }
  }

  private rejectPendingWaiters(message: string): void {
    const pending = this.waiters.splice(0, this.waiters.length);
    for (const waiter of pending) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error(message));
    }
  }

  private parseBlock(block: string): void {
    const lines = block.split('\n');
    let eventName = 'message';
    let id: string | undefined;
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('id:')) {
        id = line.slice(3).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;

    const rawData = dataLines.join('\n');
    let parsed: unknown = rawData;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      parsed = rawData;
    }

    const frame: SseFrame = {
      event: eventName,
      id,
      rawData,
      data: parsed,
      receivedAtMs: Date.now(),
    };
    this.frames.push(frame);

    for (let i = this.waiters.length - 1; i >= 0; i -= 1) {
      const waiter = this.waiters[i];
      if (waiter?.predicate(frame)) {
        clearTimeout(waiter.timer);
        this.waiters.splice(i, 1);
        waiter.resolve(frame);
      }
    }
  }

  private createEventWaiter(
    predicate: (frame: SseFrame) => boolean,
    timeoutMs: number,
    afterIndex: number,
  ): { promise: Promise<SseFrame>; cancel: () => void } {
    for (let i = afterIndex; i < this.frames.length; i += 1) {
      const existing = this.frames[i];
      if (existing && predicate(existing)) {
        return { promise: Promise.resolve(existing), cancel: () => {} };
      }
    }

    if (this.closed) {
      return {
        promise: Promise.reject(
          new Error('SSE stream already closed before expected event arrived'),
        ),
        cancel: () => {},
      };
    }

    let cancel = () => {};
    const promise = new Promise<SseFrame>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.resolve === resolve);
        if (idx !== -1) this.waiters.splice(idx, 1);
        reject(
          new Error(
            `Timed out after ${timeoutMs}ms waiting for SSE event. Received ${this.frames.length} frames: ` +
              JSON.stringify(this.frames.map((f) => ({ event: f.event, data: f.data }))),
          ),
        );
      }, timeoutMs);

      const entry = { predicate, resolve, reject, timer };
      this.waiters.push(entry);

      cancel = () => {
        clearTimeout(timer);
        const idx = this.waiters.indexOf(entry);
        if (idx !== -1) {
          this.waiters.splice(idx, 1);
        }
      };
    });

    return { promise, cancel };
  }

  waitForEvent(
    predicate: (frame: SseFrame) => boolean,
    timeoutMs = 5_000,
    afterIndex = 0,
  ): Promise<SseFrame> {
    return this.createEventWaiter(predicate, timeoutMs, afterIndex).promise;
  }

  async measureLatency(
    triggerAction: () => Promise<void>,
    predicate: (frame: SseFrame) => boolean,
    maxLatencyMs = 1_000,
  ): Promise<{ frame: SseFrame; latencyMs: number }> {
    const startIndex = this.frames.length;
    const { promise: waitPromise, cancel } = this.createEventWaiter(
      predicate,
      Math.max(maxLatencyMs + 2_000, 3_000),
      startIndex,
    );
    const t0 = Date.now();
    try {
      await triggerAction();
    } catch (err: unknown) {
      cancel();
      waitPromise.catch(() => undefined);
      throw err;
    }
    const frame = await waitPromise;
    const latencyMs = frame.receivedAtMs - t0;
    if (latencyMs >= maxLatencyMs) {
      throw new Error(
        `SSE event "${frame.event}" exceeded max latency: ${latencyMs}ms >= ${maxLatencyMs}ms`,
      );
    }
    return { frame, latencyMs };
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.controller.abort();
    this.rejectPendingWaiters('SSE stream closed before expected event arrived');
  }
}
