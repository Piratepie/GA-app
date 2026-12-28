import {
  NOTIFICATION_EVENTS,
  type NotificationEvent,
  type NotificationGroup,
} from '@ga-app/shared';
import type { Logger } from 'pino';
import { generateVAPIDKeys, type RequestOptions, sendNotification } from 'web-push';
import type { Env } from '../../env.js';
import type { PrismaClient, PushDevice } from '../../generated/prisma/client.js';
import { webUrl } from '../mail/notifications.js';
import { DEVICE_ADDED_TEXT, PUSH_TEXTS } from './texts.js';

/** After this many seconds, a phone that was off does not get it any more: it is old news. */
const KEEP_SECONDS: Record<NotificationGroup, number> = {
  agenda: 24 * 60 * 60,
  voting: 60 * 60,
  speaking: 5 * 60,
  proposals: 24 * 60 * 60,
  topics: 24 * 60 * 60,
};
const PARALLELISM = 50;
const TIMEOUT_MS = 10_000;

interface PushNews {
  event: NotificationEvent;
  title: string;
  path: string;
  /** A newer notification about the same thing replaces the older one. */
  tag: string;
}

type Post = typeof sendNotification;

/**
 * Sends notifications to phones and browsers, also when the app is closed. The text is encrypted
 * for the device: the company that delivers it sees that a device gets something, not what.
 */
export class PushSender {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly env: Env,
    private readonly logger: Logger,
    private readonly post: Post = sendNotification,
  ) {}

  /** False when an administrator switched it off for everybody. */
  async isEnabled(): Promise<boolean> {
    const config = await this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { hidePush: true },
    });
    return config?.hidePush !== true;
  }

  /** Made once. With other keys, everybody would have to switch notifications on again. */
  async keys() {
    const existing = await this.prisma.pushKeys.findUnique({ where: { id: 1 } });
    if (existing) return existing;
    await this.prisma.pushKeys.createMany({
      data: [generateVAPIDKeys()],
      skipDuplicates: true,
    });
    return this.prisma.pushKeys.findUniqueOrThrow({ where: { id: 1 } });
  }

  /** Never fails: the notification is in the app as well. */
  async send({ event, title, path, tag }: PushNews, userIds: readonly string[]): Promise<void> {
    if (userIds.length === 0) return;
    try {
      if (!(await this.isEnabled())) return;
      const devices = await this.prisma.pushDevice.findMany({
        where: { userId: { in: [...userIds] }, user: { isBanned: false } },
      });
      const { group, isUrgent } = NOTIFICATION_EVENTS[event];
      await this.deliver(
        devices,
        { title: PUSH_TEXTS[event], body: title, navigate: webUrl({ env: this.env }, path), tag },
        { TTL: KEEP_SECONDS[group ?? 'topics'], urgency: isUrgent ? 'high' : 'normal' },
      );
    } catch (err) {
      this.logger.warn({ err, event }, 'Could not send notifications to phones');
    }
  }

  /** Shows somebody who switches it on that it works. */
  async welcome(device: PushDevice): Promise<void> {
    try {
      await this.deliver(
        [device],
        {
          title: DEVICE_ADDED_TEXT,
          navigate: webUrl({ env: this.env }, '/notifications'),
          tag: 'welcome',
        },
        { TTL: 60, urgency: 'high' },
      );
    } catch (err) {
      this.logger.warn({ err }, 'Could not send a first notification');
    }
  }

  private async deliver(
    devices: readonly PushDevice[],
    notification: { title: string; body?: string; navigate: string; tag: string },
    options: RequestOptions,
  ): Promise<void> {
    if (devices.length === 0) return;
    const { publicKey, privateKey } = await this.keys();
    // Apple only accepts a web address or an e-mail address to contact.
    const subject = this.env.APP_ORIGIN.startsWith('https:')
      ? this.env.APP_ORIGIN
      : 'mailto:nobody@localhost';
    // Safari can show this format by itself; elsewhere public/sw.js reads it.
    const payload = JSON.stringify({ web_push: 8030, notification });
    const gone: string[] = [];
    const failed: Array<number | string> = [];
    const queue = [...devices];
    const work = async () => {
      for (let device = queue.shift(); device; device = queue.shift()) {
        const { endpoint, p256dh, auth } = device;
        try {
          await this.post({ endpoint, keys: { p256dh, auth } }, payload, {
            ...options,
            timeout: TIMEOUT_MS,
            vapidDetails: { subject, publicKey, privateKey },
          });
        } catch (err) {
          const status = statusOf(err);
          if (status === 404 || status === 410) gone.push(endpoint);
          else failed.push(status ?? 'no answer');
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLELISM }, work));
    if (gone.length > 0) {
      await this.prisma.pushDevice.deleteMany({ where: { endpoint: { in: gone } } });
    }
    if (failed.length > 0) {
      // Without the addresses: those belong to people.
      this.logger.warn(
        { failed: failed.length, reasons: [...new Set(failed)] },
        'Some notifications did not reach a phone',
      );
    }
  }
}

function statusOf(err: unknown): number | null {
  const status = err instanceof Error && 'statusCode' in err ? err.statusCode : null;
  return typeof status === 'number' ? status : null;
}
