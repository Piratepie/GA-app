import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEventSource } from './useEventSource';

/** Stands in for the browser's own class: the test decides when it opens, fails or hears something. */
class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static all: FakeEventSource[] = [];
  static get last(): FakeEventSource {
    const last = FakeEventSource.all.at(-1);
    if (!last) throw new Error('Nothing connected yet');
    return last;
  }
  readyState = FakeEventSource.CONNECTING;
  onopen?: () => void;
  onerror?: () => void;
  constructor(readonly url: string) {
    super();
    FakeEventSource.all.push(this);
  }
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
  open() {
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
  }
  /** What a browser does after an error page: it closes the stream for good. */
  refuse() {
    this.readyState = FakeEventSource.CLOSED;
    this.onerror?.();
  }
  /** What a browser does after a lost connection: it tries again by itself. */
  drop() {
    this.readyState = FakeEventSource.CONNECTING;
    this.onerror?.();
  }
  hear(name: string, data: unknown = {}) {
    this.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(data) }));
  }
}

const connections = () => FakeEventSource.all.length;
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

function listen() {
  const onChange = vi.fn();
  const onReconnect = vi.fn();
  const { unmount } = renderHook(() =>
    useEventSource('/sse/user', { 'config.updated': onChange }, onReconnect),
  );
  return { onChange, onReconnect, unmount };
}

describe('useEventSource', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeEventSource);
    FakeEventSource.all = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('passes on what it hears, and does not fetch again after a normal start', () => {
    const { onChange, onReconnect } = listen();
    FakeEventSource.last.open();
    FakeEventSource.last.hear('config.updated', { id: 1 });
    expect(onChange).toHaveBeenCalledWith({ id: 1 });
    expect(onReconnect).not.toHaveBeenCalled();
  });

  it('connects again after an error page, and then fetches what was missed', () => {
    const { onChange, onReconnect } = listen();
    FakeEventSource.last.open();
    FakeEventSource.last.refuse();
    wait(1);
    expect(connections()).toBe(2);
    expect(onReconnect).not.toHaveBeenCalled();
    FakeEventSource.last.open();
    expect(onReconnect).toHaveBeenCalledOnce();
    FakeEventSource.last.hear('config.updated');
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('also fetches again when the very first try failed', () => {
    const { onReconnect } = listen();
    FakeEventSource.last.refuse();
    wait(1);
    FakeEventSource.last.open();
    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it('waits longer after each failure, but never gives up', () => {
    listen();
    for (let failure = 0; failure < 10; failure += 1) {
      FakeEventSource.last.refuse();
      wait(30);
    }
    expect(connections()).toBe(11);
    FakeEventSource.last.refuse();
    wait(10);
    expect(connections()).toBe(11);
    wait(20);
    expect(connections()).toBe(12);
    // Once it worked, the next failure starts with a short wait again
    FakeEventSource.last.open();
    FakeEventSource.last.refuse();
    wait(1);
    expect(connections()).toBe(13);
  });

  it('leaves a lost connection to the browser', () => {
    const { onReconnect } = listen();
    FakeEventSource.last.open();
    FakeEventSource.last.drop();
    wait(5);
    expect(connections()).toBe(1);
    FakeEventSource.last.open();
    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it('starts over when the line is dead without an error, and not while pings arrive', () => {
    listen();
    FakeEventSource.last.open();
    for (let ping = 0; ping < 5; ping += 1) {
      wait(25);
      FakeEventSource.last.hear('ping');
    }
    expect(connections()).toBe(1);
    const dead = FakeEventSource.last;
    wait(60);
    expect(connections()).toBe(2);
    expect(dead.readyState).toBe(FakeEventSource.CLOSED);
  });

  it('stops when the page is left', () => {
    const { unmount } = listen();
    FakeEventSource.last.refuse();
    unmount();
    wait(120);
    expect(connections()).toBe(1);
  });
});
