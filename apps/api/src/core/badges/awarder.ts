import { AUTOMATIC_BADGES, type AutomaticBadgeId } from '@ga-app/shared';
import type { Logger } from 'pino';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { FORMER_MEMBER_ID } from '../db/users.js';
import { BADGE_COUNTERS } from './counters.js';

/** The number an administrator chose, or else the default. */
export function badgeGoal(id: AutomaticBadgeId, chosen: number | null): number {
  return chosen ?? AUTOMATIC_BADGES[id].goal;
}

export class BadgeAwarder {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly logger: Logger,
  ) {}

  /**
   * Call this after somebody did something that counts for these badges. It gives those whose goal
   * is reached. A failure is logged only, because a badge must never stop the work itself.
   */
  async awardIfEligible(userId: string, ...badgeIds: AutomaticBadgeId[]): Promise<void> {
    if (userId === FORMER_MEMBER_ID) return;
    const uid = userId.toLowerCase();
    try {
      const open = await this.prisma.badge.findMany({
        where: { id: { in: badgeIds }, isAutomatic: true, userBadges: { none: { userId: uid } } },
        select: { id: true, goal: true },
      });
      for (const badgeId of badgeIds) {
        const badge = open.find(({ id }) => id === badgeId);
        if (!badge) continue;
        const count = await BADGE_COUNTERS[badgeId](this.prisma, uid);
        if (count < badgeGoal(badgeId, badge.goal)) continue;
        await this.prisma.userBadge.createMany({
          data: [{ userId: uid, badgeId }],
          skipDuplicates: true,
        });
      }
    } catch (err) {
      this.logger.warn({ err, userId: uid, badgeIds }, 'Failed to award badges (non-fatal)');
    }
  }
}
