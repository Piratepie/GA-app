import type { AutomaticBadgeId } from '@ga-app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';

type Counter = (prisma: PrismaClient, userId: string) => Promise<number>;

const questions: Counter = (prisma, userId) =>
  prisma.question.count({ where: { authorUserId: userId } });

const upvotesGiven: Counter = async (prisma, userId) => {
  const [onQuestions, onMessages] = await Promise.all([
    prisma.questionUpvote.count({ where: { userId } }),
    prisma.liveMessageUpvote.count({ where: { userId } }),
  ]);
  return onQuestions + onMessages;
};

const timesOnTheFloor: Counter = (prisma, userId) =>
  prisma.speakerRequest.count({ where: { userId, calledAt: { not: null } } });

/**
 * How far somebody is with each automatic badge. Only use what others can see anyway, because the
 * team sees who has a badge: nothing about secret votes, anonymous messages or applications.
 */
export const BADGE_COUNTERS: Record<AutomaticBadgeId, Counter> = {
  PRESENT: (prisma, holderUserId) =>
    prisma.votingTicket.count({
      where: { holderUserId, presentAt: { not: null }, session: { type: 'ROLL_CALL' } },
    }),

  NEWCOMER: upvotesGiven,
  LOVE_GIVER: upvotesGiven,
  CHEERGIVER: (prisma, userId) => prisma.answerClap.count({ where: { userId } }),

  FIRST_QUESTION: questions,
  QUESTIONS_MASTER: questions,
  /** Topics in which their question is the oldest. */
  FIRST_DANCE: async (prisma, userId) => {
    const [row] = await prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM questions mine
      WHERE mine.author_user_id = ${userId} AND NOT EXISTS (
        SELECT 1 FROM questions other
        WHERE other.topic_id = mine.topic_id
          AND (other.created_at, other.id) < (mine.created_at, mine.id)
      )`;
    return row?.count ?? 0;
  },
  /** The most upvotes from others on one question. Anonymous questions do not count. */
  CROWD_FAVOURITE: async (prisma, authorUserId) => {
    const [written, live] = await Promise.all([
      prisma.questionUpvote.groupBy({
        by: ['questionId'],
        where: { question: { authorUserId }, userId: { not: authorUserId } },
        _count: true,
      }),
      prisma.liveMessageUpvote.groupBy({
        by: ['messageId'],
        where: {
          message: { authorUserId, isAnonymous: false, type: 'QUESTION' },
          userId: { not: authorUserId },
        },
        _count: true,
      }),
    ]);
    return Math.max(0, ...[...written, ...live].map((question) => question._count));
  },

  RISING_STAR: (prisma, userId) =>
    prisma.topic.count({
      where: { publishedSince: { lte: new Date() }, subjects: { some: { userId } } },
    }),
  /** Questions, not answers, so that answering in small pieces does not help. */
  KNOW_IT_ALL: (prisma, authorUserId) =>
    prisma.question.count({ where: { answers: { some: { authorUserId } } } }),
  /** The most claps from others on one answer. */
  STANDING_OVATION: async (prisma, authorUserId) => {
    const answers = await prisma.answerClap.groupBy({
      by: ['answerId'],
      where: { answer: { authorUserId }, userId: { not: authorUserId } },
      _count: true,
    });
    return Math.max(0, ...answers.map((answer) => answer._count));
  },

  FIRST_SPEECH: timesOnTheFloor,
  MIC_CATCHER: timesOnTheFloor,

  LAWMAKER: (prisma, submittedById) =>
    prisma.proposal.count({ where: { submittedById, status: 'PUBLISHED' } }),
  CHANGE_MAKER: (prisma, submittedById) =>
    prisma.proposal.count({ where: { submittedById, status: 'PUBLISHED', outcome: 'ADOPTED' } }),
};
