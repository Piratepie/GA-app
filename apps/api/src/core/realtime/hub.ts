export interface RealtimeSubscriber {
  send: (event: string, payload: unknown, serialized?: string) => Promise<void> | void;
  close: () => void;
}

export const realtimeChannels = {
  user: (userId: string) => `user:${userId}`,
  agenda: (eventId: string) => `agenda:${eventId}`,
  startingOrganisation: (eventId: string) => `starting-organisation:${eventId}`,
  topic: (topicId: string) => `topic:${topicId}`,
  votingSession: (sessionId: string) => `voting-session:${sessionId}`,
} as const;

export class RealtimeHub {
  private readonly channels = new Map<string, Set<RealtimeSubscriber>>();

  subscribe(channel: string, subscriber: RealtimeSubscriber): () => void {
    let set = this.channels.get(channel);
    if (!set) {
      set = new Set();
      this.channels.set(channel, set);
    }
    set.add(subscriber);

    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      const current = this.channels.get(channel);
      if (!current) return;
      current.delete(subscriber);
      if (current.size === 0) {
        this.channels.delete(channel);
      }
    };
  }

  private evictSubscriber(
    channel: string,
    subscribers: Set<RealtimeSubscriber>,
    subscriber: RealtimeSubscriber,
  ): void {
    const removed = subscribers.delete(subscriber);
    if (subscribers.size === 0 && this.channels.get(channel) === subscribers) {
      this.channels.delete(channel);
    }
    if (!removed) return;
    try {
      subscriber.close();
    } catch {
      // Ignore errors while closing broken subscriber
    }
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
            this.evictSubscriber(channel, subscribers, subscriber);
          });
        }
      } catch {
        this.evictSubscriber(channel, subscribers, subscriber);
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

  closeAll(): void {
    for (const subscribers of this.channels.values()) {
      const closing = [...subscribers];
      // Clear first so an in-flight send() that rejects cannot evict and close the subscriber again.
      subscribers.clear();
      for (const subscriber of closing) {
        try {
          subscriber.close();
        } catch {
          // Ignore errors during shutdown
        }
      }
    }
    this.channels.clear();
  }
}
