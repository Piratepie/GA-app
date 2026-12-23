import type { AddPushDeviceInput, FollowTargetType, NotificationGroup } from '@ga-app/shared';
import type { Notification, PrismaClient, PushDevice } from '../../generated/prisma/client.js';

const MAX_LISTED = 50;

export class NotificationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  listNewest(userId: string): Promise<Notification[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_LISTED,
    });
  }

  countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, ids: readonly string[] | undefined): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(ids ? { id: { in: [...ids] } } : {}) },
      data: { readAt: new Date() },
    });
  }

  async setMuted(userId: string, muted: readonly NotificationGroup[]): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { mutedNotifications: [...new Set(muted)] },
    });
  }

  async isFollowing(userId: string, targetType: FollowTargetType, targetId: string) {
    return (await this.prisma.follow.count({ where: { userId, targetType, targetId } })) > 0;
  }

  async follow(userId: string, targetType: FollowTargetType, targetId: string): Promise<void> {
    await this.prisma.follow.createMany({
      data: [{ userId, targetType, targetId }],
      skipDuplicates: true,
    });
  }

  async unfollow(userId: string, targetType: FollowTargetType, targetId: string): Promise<void> {
    await this.prisma.follow.deleteMany({ where: { userId, targetType, targetId } });
  }

  /** A device belongs to the last person who switched it on. */
  saveDevice(userId: string, { endpoint, keys }: AddPushDeviceInput): Promise<PushDevice> {
    return this.prisma.pushDevice.upsert({
      where: { endpoint },
      create: { endpoint, userId, ...keys },
      update: { userId, ...keys },
    });
  }

  async hasDevice(userId: string, endpoint: string): Promise<boolean> {
    return (await this.prisma.pushDevice.count({ where: { userId, endpoint } })) > 0;
  }

  async removeDevice(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushDevice.deleteMany({ where: { userId, endpoint } });
  }

  async removeDeviceOfOthers(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushDevice.deleteMany({ where: { userId: { not: userId }, endpoint } });
  }
}
