import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEventSource, useEventSourceConnected } from './useEventSource';

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener() {}

  close() {
    this.closed = true;
  }
}

describe('useEventSource connection tracking', () => {
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    FakeEventSource.instances = [];
    globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;
  });

  afterEach(() => {
    globalThis.EventSource = originalEventSource;
  });

  it('tracks open, error, reconnect, and unmount state per stream URL', () => {
    const url = '/api/v1/sse/topics/topic-1';
    const onReconnect = vi.fn();

    const observer = renderHook(() => useEventSourceConnected(url));
    expect(observer.result.current).toBe(false);

    const stream = renderHook(() => useEventSource(url, { 'topic.updated': vi.fn() }, onReconnect));
    expect(stream.result.current).toBe(false);
    expect(observer.result.current).toBe(false);

    const instance = FakeEventSource.instances[0];
    expect(instance).toBeDefined();

    act(() => {
      instance?.onopen?.();
    });
    expect(stream.result.current).toBe(true);
    expect(observer.result.current).toBe(true);
    expect(onReconnect).not.toHaveBeenCalled();

    act(() => {
      instance?.onerror?.();
    });
    expect(stream.result.current).toBe(false);
    expect(observer.result.current).toBe(false);

    act(() => {
      instance?.onopen?.();
    });
    expect(stream.result.current).toBe(true);
    expect(observer.result.current).toBe(true);
    expect(onReconnect).toHaveBeenCalledTimes(1);

    stream.unmount();
    expect(observer.result.current).toBe(false);
    expect(instance?.closed).toBe(true);
  });
});
