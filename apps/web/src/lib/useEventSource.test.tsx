import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEventSource, useEventSourceConnected } from './useEventSource';

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private readonly handlers = new Map<string, (event: { data: string }) => void>();

  constructor(public readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(name: string, handler: (event: { data: string }) => void) {
    this.handlers.set(name, handler);
  }

  /** The server sends an event. */
  receive(name: string) {
    this.handlers.get(name)?.({ data: '{}' });
  }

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

  function connect(url: string) {
    const onReconnect = vi.fn();
    const observer = renderHook(() => useEventSourceConnected(url));
    const stream = renderHook(() => useEventSource(url, { 'topic.updated': vi.fn() }, onReconnect));
    const [source] = FakeEventSource.instances;
    if (!source) throw new Error('No stream was opened');
    return { observer, stream, source, onReconnect };
  }

  it('tracks arriving events, errors, reconnects and unmounting per stream URL', () => {
    const { observer, stream, source, onReconnect } = connect('/api/v1/sse/topics/topic-1');
    const open = () =>
      act(() => {
        source.onopen?.();
        source.receive('connected');
      });
    expect(stream.result.current).toBe(false);
    expect(observer.result.current).toBe(false);

    open();
    expect(stream.result.current).toBe(true);
    expect(observer.result.current).toBe(true);
    expect(onReconnect).not.toHaveBeenCalled();

    act(() => source.onerror?.());
    expect(stream.result.current).toBe(false);
    expect(observer.result.current).toBe(false);

    open();
    expect(observer.result.current).toBe(true);
    expect(onReconnect).toHaveBeenCalledTimes(1);

    stream.unmount();
    expect(observer.result.current).toBe(false);
    expect(source.closed).toBe(true);
  });

  it('does not count a stream that opens but delivers nothing', () => {
    const { observer, source } = connect('/api/v1/sse/topics/held-back');
    act(() => source.onopen?.());
    expect(observer.result.current).toBe(false);
  });

  it('stops counting a stream that went silent, until the next ping', () => {
    vi.useFakeTimers();
    try {
      const { observer, source } = connect('/api/v1/sse/topics/silent');
      act(() => source.receive('connected'));
      act(() => vi.advanceTimersByTime(50_000));
      act(() => source.receive('ping'));
      act(() => vi.advanceTimersByTime(50_000));
      expect(observer.result.current).toBe(true);

      act(() => vi.advanceTimersByTime(10_000));
      expect(observer.result.current).toBe(false);

      act(() => source.receive('ping'));
      expect(observer.result.current).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
