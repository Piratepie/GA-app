import type { BadgeAutoTrigger } from '@ga-app/shared';
import type { Logger } from 'pino';
import type { PrismaClient } from '../../generated/prisma/client.js';

export interface BadgeAwardContext {
  topicId?: string;
}

export class BadgeAwarder {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly logger: Logger,
  ) {}

  async awardBadge(userId: string, badgeId: string): Promise<void> {
    try {
      await this.prisma.userBadge.createMany({
        data: [{ userId: userId.toLowerCase(), badgeId }],
        skipDuplicates: true,
      });
    } catch (err) {
      this.logger.warn({ err, userId, badgeId }, 'Failed to award badge (non-fatal)');
    }
  }

  async awardIfEligible(
    userId: string,
    trigger: BadgeAutoTrigger,
    context?: BadgeAwardContext,
  ): Promise<void> {
    const uid = userId.toLowerCase();
    try {
      switch (trigger) {
        case 'RISING_STAR':
          await this.awardBadge(uid, 'RISING_STAR');
          return;
        case 'FIRST_QUESTION': {
          const count = await this.prisma.question.count({ where: { authorUserId: uid } });
          if (count >= 1) await this.awardBadge(uid, 'FIRST_QUESTION');
          return;
        }
        case 'QUESTIONS_MASTER': {
          const count = await this.prisma.question.count({ where: { authorUserId: uid } });
          if (count >= 10) await this.awardBadge(uid, 'QUESTIONS_MASTER');
          return;
        }
        case 'FIRST_DANCE': {
          if (!context?.topicId) return;
          const count = await this.prisma.question.count({ where: { topicId: context.topicId } });
          if (count === 1) await this.awardBadge(uid, 'FIRST_DANCE');
          return;
        }
        case 'NEWCOMER': {
          const [qUpvotes, mUpvotes] = await Promise.all([
            this.prisma.questionUpvote.count({ where: { userId: uid } }),
            this.prisma.liveMessageUpvote.count({ where: { userId: uid } }),
          ]);
          if (qUpvotes + mUpvotes >= 1) await this.awardBadge(uid, 'NEWCOMER');
          return;
        }
        case 'LOVE_GIVER': {
          const [qUpvotes, mUpvotes] = await Promise.all([
            this.prisma.questionUpvote.count({ where: { userId: uid } }),
            this.prisma.liveMessageUpvote.count({ where: { userId: uid } }),
          ]);
          if (qUpvotes + mUpvotes >= 15) await this.awardBadge(uid, 'LOVE_GIVER');
          return;
        }
        case 'CHEERGIVER': {
          const claps = await this.prisma.answerClap.count({ where: { userId: uid } });
          if (claps >= 15) await this.awardBadge(uid, 'CHEERGIVER');
          return;
        }
      }
    } catch (err) {
      this.logger.warn(
        { err, userId: uid, trigger },
        'Failed evaluating badge trigger (non-fatal)',
      );
    }
  }
}
