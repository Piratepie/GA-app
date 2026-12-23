import type { AutomaticBadgeId, BadgeRuleInput, SaveBadgeInput } from '@ga-app/shared';
import { createId } from '@paralleldrive/cuid2';
import { BADGE_COUNTERS } from '../../core/badges/counters.js';
import type { Badge, Prisma, PrismaClient } from '../../generated/prisma/client.js';

const BADGE = { badge: true } as const;
export type UserBadgeRow = Prisma.UserBadgeGetPayload<{ include: typeof BADGE }>;

export class BadgesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(): Promise<Badge[]> {
    return this.prisma.badge.findMany({ orderBy: [{ isBuiltIn: 'desc' }, { name: 'asc' }] });
  }

  find(id: string): Promise<Badge | null> {
    return this.prisma.badge.findUnique({ where: { id } });
  }

  create(input: SaveBadgeInput): Promise<Badge> {
    return this.prisma.badge.create({ data: { id: createId(), ...input } });
  }

  update(id: string, input: SaveBadgeInput): Promise<Badge> {
    return this.prisma.badge.update({ where: { id }, data: input });
  }

  setRule(id: string, { isOn, goal }: BadgeRuleInput): Promise<Badge> {
    return this.prisma.badge.update({ where: { id }, data: { isAutomatic: isOn, goal } });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.badge.delete({ where: { id } });
  }

  async isImage(id: string): Promise<boolean> {
    return (await this.prisma.mediaFile.count({ where: { id, kind: 'IMAGE' } })) === 1;
  }

  async userExists(id: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { id } })) === 1;
  }

  listEarned(userId: string): Promise<UserBadgeRow[]> {
    return this.prisma.userBadge.findMany({
      where: { userId },
      orderBy: [{ earnedAt: 'desc' }, { badgeId: 'asc' }],
      include: BADGE,
    });
  }

  /** Those that somebody can still earn by doing something. */
  listOpen(userId: string): Promise<{ id: string }[]> {
    return this.prisma.badge.findMany({
      where: { isAutomatic: true, isBuiltIn: true, userBadges: { none: { userId } } },
      select: { id: true },
    });
  }

  countFor(badgeId: AutomaticBadgeId, userId: string): Promise<number> {
    return BADGE_COUNTERS[badgeId](this.prisma, userId);
  }

  findEarned(userId: string, badgeId: string): Promise<UserBadgeRow | null> {
    return this.prisma.userBadge.findUnique({
      where: { userId_badgeId: { userId, badgeId } },
      include: BADGE,
    });
  }

  /** Keeps the first moment, also when two devices open the badge together. */
  async markSeen(userId: string, badgeId: string): Promise<void> {
    await this.prisma.userBadge.updateMany({
      where: { userId, badgeId, firstSeenAt: null },
      data: { firstSeenAt: new Date() },
    });
  }

  /** Does nothing when the user already has the badge. */
  async award(userId: string, badgeId: string): Promise<void> {
    await this.prisma.userBadge.createMany({
      data: [{ userId, badgeId }],
      skipDuplicates: true,
    });
  }

  async revoke(userId: string, badgeId: string): Promise<void> {
    await this.prisma.userBadge.deleteMany({ where: { userId, badgeId } });
  }
}
