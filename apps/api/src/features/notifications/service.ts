import {
  type FollowDto,
  type FollowTargetType,
  NotificationEventSchema,
  NotificationGroupSchema,
  type NotificationListDto,
  type NotificationSettingsDto,
  type ReadNotificationsInput,
} from '@ga-app/shared';
import { notFound } from '../../core/errors.js';
import { assertModuleEnabled } from '../../core/modules/registry.js';
import { FOLLOW_TARGETS } from '../../core/notifications/follow-targets.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { AppDeps } from '../../types.js';
import type { NotificationsRepository } from './repository.js';

export class NotificationsService {
  constructor(
    private readonly repo: NotificationsRepository,
    private readonly deps: Pick<AppDeps, 'prisma'>,
  ) {}

  async list(actor: CurrentUser): Promise<NotificationListDto> {
    const [rows, unreadCount] = await Promise.all([
      this.repo.listNewest(actor.id),
      this.repo.countUnread(actor.id),
    ]);
    return {
      notifications: rows.flatMap((row) => {
        // An older version of the app does not know the events of a newer one.
        const event = NotificationEventSchema.safeParse(row.event).data;
        if (!event) return [];
        const { id, title, path, count, readAt, createdAt } = row;
        const isRead = readAt !== null;
        return { id, event, title, path, count, isRead, createdAt: createdAt.toISOString() };
      }),
      unreadCount,
    };
  }

  async markRead(input: ReadNotificationsInput, actor: CurrentUser): Promise<NotificationListDto> {
    await this.repo.markRead(actor.id, input.ids);
    return this.list(actor);
  }

  settings(actor: CurrentUser): NotificationSettingsDto {
    return {
      muted: NotificationGroupSchema.options.filter((group) =>
        actor.mutedNotifications.includes(group),
      ),
    };
  }

  async saveSettings(
    { muted }: NotificationSettingsDto,
    actor: CurrentUser,
  ): Promise<NotificationSettingsDto> {
    await this.repo.setMuted(actor.id, muted);
    return { muted };
  }

  async isFollowing(type: FollowTargetType, id: string, actor: CurrentUser): Promise<FollowDto> {
    return { isFollowing: await this.repo.isFollowing(actor.id, type, id) };
  }

  async follow(type: FollowTargetType, id: string, actor: CurrentUser): Promise<FollowDto> {
    const target = FOLLOW_TARGETS[type];
    await assertModuleEnabled(this.deps.prisma, target.module);
    if (!(await target.isPublished(this.deps.prisma, id))) {
      throw notFound('FOLLOW_TARGET_NOT_FOUND', 'This does not exist, or is not published');
    }
    await this.repo.follow(actor.id, type, id);
    return { isFollowing: true };
  }

  async unfollow(type: FollowTargetType, id: string, actor: CurrentUser): Promise<FollowDto> {
    await this.repo.unfollow(actor.id, type, id);
    return { isFollowing: false };
  }
}
