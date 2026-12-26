import { tooManyRequests } from '../errors.js';

export interface RealtimeSubscriber {
  send: (event: string, payload: unknown, serialized?: string) => Promise<void> | void;
  close: () => void;
  userId?: string;
  sessionId?: string;
}

export interface RealtimeHubOptions {
  maxPerUser?: number;
  maxTotal?: number;
}

const DEFAULT_MAX_SSE_PER_USER = 50;
/** Every open page has two or three streams, so an assembly of 1,000 people needs about 3,000. */
const DEFAULT_MAX_SSE_TOTAL = 10_000;

export const realtimeChannels = {
  user: (userId: string) => `user:${userId}`,
  agenda: (eventId: string) => `agenda:${eventId}`,
  startingOrganisation: (eventId: string) => `starting-organisation:${eventId}`,
  topic: (topicId: string) => `topic:${topicId}`,
  votingSession: (sessionId: string) => `voting-session:${sessionId}`,
} as const;

export class RealtimeHub {
  private readonly channels = new Map<string, Set<RealtimeSubscriber>>();
  private readonly subscriberChannel = new Map<RealtimeSubscriber, string>();
  private readonly userSubscribers = new Map<string, Set<RealtimeSubscriber>>();
  private readonly sessionSubscribers = new Map<string, Set<RealtimeSubscriber>>();
  private readonly maxPerUser: number;
  private readonly maxTotal: number;

  constructor(options: RealtimeHubOptions = {}) {
    this.maxPerUser = options.maxPerUser ?? DEFAULT_MAX_SSE_PER_USER;
    this.maxTotal = options.maxTotal ?? DEFAULT_MAX_SSE_TOTAL;
  }

  assertCanSubscribe(): void {
    if (this.subscriberChannel.size >= this.maxTotal) {
      throw tooManyRequests(
        'TOO_MANY_CONNECTIONS',
        'Server realtime connection limit reached; please try again shortly',
      );
    }
  }

  /**
   * Makes room for a new stream of somebody by closing their oldest. Refusing the new one would
   * leave a phone that lost its connection without live updates, because the server notices only
   * after a while that the old streams are gone, and a browser does not try again after an error.
   */
  private closeOldest(userId: string): void {
    const streams = this.userSubscribers.get(userId);
    const [oldest] = streams ?? [];
    if (!streams || !oldest || streams.size < this.maxPerUser) return;
    const channel = this.subscriberChannel.get(oldest);
    if (channel) this.evictSubscriber(channel, oldest);
  }

  subscribe(channel: string, subscriber: RealtimeSubscriber): () => void {
    if (subscriber.userId) this.closeOldest(subscriber.userId);
    this.assertCanSubscribe();

    let set = this.channels.get(channel);
    if (!set) {
      set = new Set();
      this.channels.set(channel, set);
    }
    set.add(subscriber);
    this.subscriberChannel.set(subscriber, channel);

    if (subscriber.userId) {
      let userSet = this.userSubscribers.get(subscriber.userId);
      if (!userSet) {
        userSet = new Set();
        this.userSubscribers.set(subscriber.userId, userSet);
      }
      userSet.add(subscriber);
    }

    if (subscriber.sessionId) {
      let sessionSet = this.sessionSubscribers.get(subscriber.sessionId);
      if (!sessionSet) {
        sessionSet = new Set();
        this.sessionSubscribers.set(subscriber.sessionId, sessionSet);
      }
      sessionSet.add(subscriber);
    }

    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      this.removeSubscriber(channel, subscriber);
    };
  }

  private removeSubscriber(channel: string, subscriber: RealtimeSubscriber): boolean {
    const current = this.channels.get(channel);
    const removed = current ? current.delete(subscriber) : false;
    if (current && current.size === 0) {
      this.channels.delete(channel);
    }
    if (!removed) return false;

    this.subscriberChannel.delete(subscriber);
    if (subscriber.userId) {
      const userSet = this.userSubscribers.get(subscriber.userId);
      if (userSet) {
        userSet.delete(subscriber);
        if (userSet.size === 0) {
          this.userSubscribers.delete(subscriber.userId);
        }
      }
    }
    if (subscriber.sessionId) {
      const sessionSet = this.sessionSubscribers.get(subscriber.sessionId);
      if (sessionSet) {
        sessionSet.delete(subscriber);
        if (sessionSet.size === 0) {
          this.sessionSubscribers.delete(subscriber.sessionId);
        }
      }
    }
    return true;
  }

  private evictSubscriber(channel: string, subscriber: RealtimeSubscriber): void {
    if (!this.removeSubscriber(channel, subscriber)) return;
    try {
      subscriber.close();
    } catch {
      // Ignore errors while closing broken subscriber
    }
  }

  /** After signing out, so that a stream does not outlive its session. */
  evictSession(sessionId: string): number {
    return this.evictAll(this.sessionSubscribers.get(sessionId));
  }

  /** After somebody was removed or banned. Whoever may still use the app connects again by itself. */
  evictUser(userId: string): number {
    return this.evictAll(this.userSubscribers.get(userId));
  }

  private evictAll(subscribers: ReadonlySet<RealtimeSubscriber> = new Set()): number {
    const evicted = [...subscribers];
    for (const subscriber of evicted) {
      const channel = this.subscriberChannel.get(subscriber);
      if (channel) this.evictSubscriber(channel, subscriber);
    }
    return evicted.length;
  }

  publish(channel: string, event: string, payload: unknown): void {
    const subscribers = this.channels.get(channel);
    if (!subscribers || subscribers.size === 0) return;

    const serialized = JSON.stringify(payload);
    for (const subscriber of subscribers) {
      try {
        const res = subscriber.send(event, payload, serialized);
        if (res && typeof (res as Promise<void>).catch === 'function') {
          void (res as Promise<void>).catch(() => {
            this.evictSubscriber(channel, subscriber);
          });
        }
      } catch {
        this.evictSubscriber(channel, subscriber);
      }
    }
  }

  broadcastByPrefix(prefix: string, event: string, payload: unknown): void {
    for (const channel of this.channels.keys()) {
      if (channel.startsWith(prefix)) {
        this.publish(channel, event, payload);
      }
    }
  }

  subscriberCount(channel: string): number {
    return this.channels.get(channel)?.size ?? 0;
  }

  totalSubscriberCount(): number {
    return this.subscriberChannel.size;
  }

  userSubscriberCount(userId: string): number {
    return this.userSubscribers.get(userId)?.size ?? 0;
  }

  closeAll(): void {
    const closing = [...this.subscriberChannel.keys()];
    // Clear first so an in-flight send() that rejects cannot evict and close the subscriber again.
    this.channels.clear();
    this.subscriberChannel.clear();
    this.userSubscribers.clear();
    this.sessionSubscribers.clear();
    for (const subscriber of closing) {
      try {
        subscriber.close();
      } catch {
        // Ignore errors during shutdown
      }
    }
  }
}
