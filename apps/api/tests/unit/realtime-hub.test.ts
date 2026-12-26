import { describe, expect, it, vi } from 'vitest';
import { RealtimeHub } from '../../src/core/realtime/hub.js';

describe('RealtimeHub broken subscriber cleanup', () => {
  it('evicts sync-throwing and async-rejecting subscribers, invokes close(), and prunes empty channel keys', async () => {
    const hub = new RealtimeHub();
    const syncClose = vi.fn();
    const asyncClose = vi.fn();
    const healthySend = vi.fn();
    const healthyClose = vi.fn();

    hub.subscribe('topic:broken-sync', {
      send: () => {
        throw new Error('sync write failed');
      },
      close: syncClose,
    });

    hub.subscribe('topic:broken-async', {
      send: async () => {
        throw new Error('async write failed');
      },
      close: asyncClose,
    });

    hub.subscribe('topic:mixed', {
      send: () => {
        throw new Error('broken sibling');
      },
      close: vi.fn(),
    });
    hub.subscribe('topic:mixed', {
      send: healthySend,
      close: healthyClose,
    });

    hub.publish('topic:broken-sync', 'ping', { ok: true });
    hub.publish('topic:broken-async', 'ping', { ok: true });
    hub.publish('topic:mixed', 'ping', { ok: true });

    // Wait for async rejection microtasks to settle
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(syncClose).toHaveBeenCalledTimes(1);
    expect(asyncClose).toHaveBeenCalledTimes(1);
    expect(healthySend).toHaveBeenCalledTimes(1);
    expect(healthyClose).not.toHaveBeenCalled();

    expect(hub.subscriberCount('topic:broken-sync')).toBe(0);
    expect(hub.subscriberCount('topic:broken-async')).toBe(0);
    expect(hub.subscriberCount('topic:mixed')).toBe(1);

    // Confirm internal Map pruned empty keys (no memory leak)
    const internalChannels = (hub as unknown as { channels: Map<string, Set<unknown>> }).channels;
    expect(internalChannels.has('topic:broken-sync')).toBe(false);
    expect(internalChannels.has('topic:broken-async')).toBe(false);
    expect(internalChannels.has('topic:mixed')).toBe(true);
    expect(internalChannels.size).toBe(1);
  });

  it('calls close() at most once when multiple concurrent in-flight async sends reject', async () => {
    const hub = new RealtimeHub();
    const closeSpy = vi.fn();

    hub.subscribe('topic:race', {
      send: () =>
        new Promise<void>((_, reject) => {
          setTimeout(() => reject(new Error('late async reject')), 15);
        }),
      close: closeSpy,
    });

    hub.publish('topic:race', 'e1', 1);
    hub.publish('topic:race', 'e2', 2);
    hub.publish('topic:race', 'e3', 3);

    await new Promise((resolve) => setTimeout(resolve, 45));

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(hub.subscriberCount('topic:race')).toBe(0);
    const internalChannels = (hub as unknown as { channels: Map<string, Set<unknown>> }).channels;
    expect(internalChannels.has('topic:race')).toBe(false);
  });

  it('does not invoke close() when unsubscribe() completes before an in-flight async send rejects', async () => {
    const hub = new RealtimeHub();
    const closeSpy = vi.fn();

    const unsubscribe = hub.subscribe('topic:unsub-race', {
      send: () =>
        new Promise<void>((_, reject) => {
          setTimeout(() => reject(new Error('late reject after unsub')), 15);
        }),
      close: closeSpy,
    });

    hub.publish('topic:unsub-race', 'e1', 1);
    unsubscribe();

    await new Promise((resolve) => setTimeout(resolve, 45));

    expect(closeSpy).toHaveBeenCalledTimes(0);
    expect(hub.subscriberCount('topic:unsub-race')).toBe(0);
    const internalChannels = (hub as unknown as { channels: Map<string, Set<unknown>> }).channels;
    expect(internalChannels.has('topic:unsub-race')).toBe(false);
  });

  it('closes a subscriber once when an in-flight async send rejects after closeAll()', async () => {
    const hub = new RealtimeHub();
    const closeSpy = vi.fn();

    hub.subscribe('topic:shutdown-race', {
      send: () =>
        new Promise<void>((_, reject) => {
          setTimeout(() => reject(new Error('late reject after closeAll')), 15);
        }),
      close: closeSpy,
    });

    hub.publish('topic:shutdown-race', 'e1', 1);
    hub.closeAll();

    await new Promise((resolve) => setTimeout(resolve, 45));

    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('serializes the payload once per publish and shares it with every subscriber', () => {
    const hub = new RealtimeHub();
    const received: Array<{ event: string; payload: unknown; serialized?: string }> = [];
    for (let i = 0; i < 3; i += 1) {
      hub.subscribe('topic:shared', {
        send: (event, payload, serialized) => {
          received.push({ event, payload, serialized });
        },
        close: vi.fn(),
      });
    }

    const stringifySpy = vi.spyOn(JSON, 'stringify');
    try {
      const payload = { id: 'msg-1', body: 'Hello' };
      hub.publish('topic:shared', 'message.created', payload);

      expect(stringifySpy).toHaveBeenCalledTimes(1);
      expect(received).toHaveLength(3);
      for (const entry of received) {
        expect(entry.event).toBe('message.created');
        expect(entry.payload).toBe(payload);
        expect(entry.serialized).toBe(JSON.stringify(payload));
      }
    } finally {
      stringifySpy.mockRestore();
    }
  });
});

describe('RealtimeHub connection caps and eviction', () => {
  it('enforces per-user connection cap and frees capacity on unsubscribe', () => {
    const hub = new RealtimeHub({ maxPerUser: 2, maxTotal: 10 });

    const unsub1 = hub.subscribe('user:alice', {
      userId: 'alice',
      sessionId: 'sess-1',
      send: vi.fn(),
      close: vi.fn(),
    });
    hub.subscribe('topic:t1', {
      userId: 'alice',
      sessionId: 'sess-1',
      send: vi.fn(),
      close: vi.fn(),
    });

    expect(hub.userSubscriberCount('alice')).toBe(2);
    expect(() =>
      hub.subscribe('topic:t2', {
        userId: 'alice',
        sessionId: 'sess-1',
        send: vi.fn(),
        close: vi.fn(),
      }),
    ).toThrowError(expect.objectContaining({ status: 429, code: 'TOO_MANY_CONNECTIONS' }));

    // Another user can still subscribe
    hub.subscribe('user:bob', {
      userId: 'bob',
      sessionId: 'sess-2',
      send: vi.fn(),
      close: vi.fn(),
    });
    expect(hub.totalSubscriberCount()).toBe(3);

    // After unsubscribing one connection, alice can subscribe again
    unsub1();
    expect(hub.userSubscriberCount('alice')).toBe(1);
    hub.subscribe('topic:t2', {
      userId: 'alice',
      sessionId: 'sess-1',
      send: vi.fn(),
      close: vi.fn(),
    });
    expect(hub.userSubscriberCount('alice')).toBe(2);
  });

  it('enforces global connection cap across users', () => {
    const hub = new RealtimeHub({ maxPerUser: 5, maxTotal: 3 });

    const unsub1 = hub.subscribe('user:u1', { userId: 'u1', send: vi.fn(), close: vi.fn() });
    hub.subscribe('user:u2', { userId: 'u2', send: vi.fn(), close: vi.fn() });
    hub.subscribe('user:u3', { userId: 'u3', send: vi.fn(), close: vi.fn() });

    expect(() =>
      hub.subscribe('user:u4', { userId: 'u4', send: vi.fn(), close: vi.fn() }),
    ).toThrowError(expect.objectContaining({ status: 429, code: 'TOO_MANY_CONNECTIONS' }));

    unsub1();
    hub.subscribe('user:u4', { userId: 'u4', send: vi.fn(), close: vi.fn() });
    expect(hub.totalSubscriberCount()).toBe(3);
  });

  it('evictSession closes only streams belonging to that session', () => {
    const hub = new RealtimeHub();
    const s1CloseA = vi.fn();
    const s1CloseB = vi.fn();
    const s2Close = vi.fn();

    const unsubS1A = hub.subscribe('user:alice', {
      userId: 'alice',
      sessionId: 'sess-a',
      send: vi.fn(),
      close: s1CloseA,
    });
    hub.subscribe('voting-session:vs1', {
      userId: 'alice',
      sessionId: 'sess-a',
      send: vi.fn(),
      close: s1CloseB,
    });
    hub.subscribe('user:alice', {
      userId: 'alice',
      sessionId: 'sess-b',
      send: vi.fn(),
      close: s2Close,
    });

    expect(hub.evictSession('sess-a')).toBe(2);
    expect(s1CloseA).toHaveBeenCalledTimes(1);
    expect(s1CloseB).toHaveBeenCalledTimes(1);
    expect(s2Close).not.toHaveBeenCalled();
    expect(hub.subscriberCount('voting-session:vs1')).toBe(0);
    expect(hub.subscriberCount('user:alice')).toBe(1);
    expect(hub.userSubscriberCount('alice')).toBe(1);

    // Calling unsubscribe afterwards is a safe no-op
    unsubS1A();
    expect(s1CloseA).toHaveBeenCalledTimes(1);
    expect(hub.evictSession('sess-a')).toBe(0);
  });

  it('evictUser closes all streams for that user across channels and sessions', () => {
    const hub = new RealtimeHub();
    const aliceClose1 = vi.fn();
    const aliceClose2 = vi.fn();
    const bobClose = vi.fn();

    hub.subscribe('user:alice', {
      userId: 'alice',
      sessionId: 'sess-a',
      send: vi.fn(),
      close: aliceClose1,
    });
    hub.subscribe('agenda:ev1', {
      userId: 'alice',
      sessionId: 'sess-b',
      send: vi.fn(),
      close: aliceClose2,
    });
    hub.subscribe('agenda:ev1', {
      userId: 'bob',
      sessionId: 'sess-c',
      send: vi.fn(),
      close: bobClose,
    });

    expect(hub.evictUser('alice')).toBe(2);
    expect(aliceClose1).toHaveBeenCalledTimes(1);
    expect(aliceClose2).toHaveBeenCalledTimes(1);
    expect(bobClose).not.toHaveBeenCalled();
    expect(hub.userSubscriberCount('alice')).toBe(0);
    expect(hub.subscriberCount('agenda:ev1')).toBe(1);
    expect(hub.totalSubscriberCount()).toBe(1);
  });
});
