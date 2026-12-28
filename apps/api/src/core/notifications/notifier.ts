import { randomUUID } from 'node:crypto';
import { type FollowTargetType, NOTIFICATION_EVENTS, type NotificationEvent } from '@ga-app/shared';
import type { Logger } from 'pino';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { PushSender } from '../push/sender.js';
import { type RealtimeHub, realtimeChannels } from '../realtime/hub.js';

type TargetType =
  | FollowTargetType
  | 'votingSession'
  | 'agenda'
  | 'agendaItem'
  | 'agendaAmendment'
  | 'speakerRequest'
  | 'delegation'
  | 'settings';

interface Target<T extends TargetType = TargetType> {
  type: T;
  id: string;
}

interface News<T extends TargetType = TargetType> {
  event: NotificationEvent;
  target: Target<T>;
  /** Everybody who gets it can read this: never a draft, an anonymous author or a vote. */
  title: string;
  path: string;
  /** Who did it. They know already. */
  actorId?: string;
}

interface Reached {
  userId: string;
  /** False when an unread notification about the same was already there. */
  isNew: boolean;
}

/** Tells people what happened. A problem here is logged and never fails the action itself. */
export class Notifier {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly realtime: RealtimeHub,
    private readonly push: PushSender,
    private readonly logger: Logger,
  ) {}

  async notify(news: News, userIds: Iterable<string>): Promise<void> {
    const recipients = [...new Set(userIds)].filter((id) => id !== news.actorId);
    if (recipients.length === 0) return;
    try {
      const reached = await this.store(news, recipients);
      const { event, title, path, target } = news;
      for (const { userId } of reached) {
        this.realtime.publish(realtimeChannels.user(userId), 'notification.created', {
          event,
          title,
          path,
        });
      }
      // A phone hears once about a busy topic, but every time when somebody is needed now.
      const { isUrgent } = NOTIFICATION_EVENTS[event];
      const toPhone = reached.filter(({ isNew }) => isNew || isUrgent).map(({ userId }) => userId);
      // Not awaited: a thousand phones must not hold up the person who opens the vote.
      void this.push.send({ event, title, path, tag: `${event}:${target.id}` }, toPhone);
    } catch (err) {
      this.logger.warn({ err, event: news.event }, 'Could not notify people');
    }
  }

  async notifyFollowers(news: News<FollowTargetType>): Promise<void> {
    try {
      const followers = await this.prisma.follow.findMany({
        where: { targetType: news.target.type, targetId: news.target.id },
        select: { userId: true },
      });
      await this.notify(
        news,
        followers.map((follow) => follow.userId),
      );
    } catch (err) {
      this.logger.warn({ err, event: news.event }, 'Could not find who follows this');
    }
  }

  /** For something that is deleted, because these links have no foreign key. */
  async forget({ type, id }: Target): Promise<void> {
    const where = { targetType: type, targetId: id };
    try {
      await this.prisma.$transaction([
        this.prisma.follow.deleteMany({ where }),
        this.prisma.notification.deleteMany({ where }),
      ]);
    } catch (err) {
      this.logger.warn({ err, targetType: type }, 'Could not delete old notifications');
    }
  }

  /** The people who want this kind of news. Ten answers to one topic stay one unread line. */
  private async store(news: News, userIds: readonly string[]): Promise<Reached[]> {
    const { event, target, title, path } = news;
    const { group } = NOTIFICATION_EVENTS[event];
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: [...userIds] },
        ...(group && { NOT: { mutedNotifications: { has: group } } }),
      },
      select: { id: true },
      // Always the same order, so that two events at once cannot wait for each other.
      orderBy: { id: 'asc' },
    });
    const ids = users.map((user) => user.id);
    if (ids.length === 0) return [];
    return this.prisma.$queryRaw<Reached[]>`
      INSERT INTO notifications (id, user_id, event, target_type, target_id, title, path)
      SELECT new.id, new.user_id, ${event}, ${target.type}, ${target.id}, ${title}, ${path}
      FROM unnest(${ids.map(() => randomUUID())}::text[], ${ids}::text[]) AS new(id, user_id)
      ON CONFLICT (user_id, event, target_type, target_id) WHERE read_at IS NULL
      DO UPDATE SET
        count = notifications.count + 1,
        title = EXCLUDED.title,
        path = EXCLUDED.path,
        created_at = EXCLUDED.created_at
      RETURNING user_id AS "userId", count = 1 AS "isNew"`;
  }
}
