import type { FollowTargetType, ModuleKey } from '@ga-app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';

interface FollowTarget {
  module: ModuleKey;
  /** Only what everybody can see can be followed, so following never reveals a draft. */
  isPublished: (prisma: PrismaClient, id: string) => Promise<boolean>;
}

export const FOLLOW_TARGETS: Record<FollowTargetType, FollowTarget> = {
  proposal: {
    module: 'proposals',
    isPublished: async (prisma, id) =>
      (await prisma.proposal.count({ where: { id, status: 'PUBLISHED' } })) > 0,
  },
  topic: {
    module: 'topics',
    isPublished: async (prisma, id) =>
      (await prisma.topic.count({ where: { id, publishedSince: { lte: new Date() } } })) > 0,
  },
};
