import type {
  CategoryColor,
  QaOverviewDto,
  SimilarQuestionDto,
  SimilarQuestionsInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toUserSummary } from '../../core/db/users.js';
import { tooManyRequests } from '../../core/errors.js';
import { FixedWindowLimiter } from '../../core/rate-limit.js';
import { type Actor, authorOf } from './mappers.js';
import type { TopicsRepository } from './repository.js';
import type { TopicsService } from './service.js';

const MAX_SIMILAR = 5;
const EXCERPT_LENGTH = 200;
/** The form asks again after each pause in typing. */
const MAX_LOOKUPS = 60;
const LOOKUP_WINDOW_MS = 60_000;

/**
 * Finds what was already asked and answered, across topics. Drafts are left out for
 * administrators too, because they print and share the overview.
 */
export class QuestionLookupService {
  private readonly lookups = new FixedWindowLimiter(MAX_LOOKUPS, LOOKUP_WINDOW_MS);

  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
  ) {}

  async overview(filter: { eventId?: string; archived: boolean }): Promise<QaOverviewDto> {
    const rows = await this.repo.listOverview({
      publishedSince: { lte: new Date() },
      archivedAt: filter.archived ? { not: null } : null,
      ...(filter.eventId ? { eventId: filter.eventId } : {}),
    });
    return {
      topics: rows.map(({ subjects, posts, category, ...topic }) => ({
        ...topic,
        category: { name: category.name, color: category.color as CategoryColor },
        subjects: subjects.map((subject) => subject.name),
        questions: posts.map((question) => {
          const author = authorOf(question);
          return {
            id: question.id,
            summary: question.summary ?? '',
            text: question.text,
            author: author && toUserSummary(author),
            createdAt: iso(question.createdAt),
            numOfUpvotes: question._count.reactions,
            answers: question.answers.map((answer) => ({
              id: answer.id,
              author: toUserSummary(answer.author),
              text: answer.text,
              createdAt: iso(answer.createdAt),
            })),
          };
        }),
      })),
    };
  }

  /** Also covers archived topics: an answer from before the event still counts during it. */
  async similar(input: SimilarQuestionsInput, actor: Actor): Promise<SimilarQuestionDto[]> {
    const topic = await this.topics.requireVisible(input.topicId, actor);
    if (!this.lookups.hit(actor.id)) {
      throw tooManyRequests('TOO_MANY_LOOKUPS', 'Too many searches. Wait a minute.');
    }
    const words = input.text.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    const from = { topicId: topic.id, eventId: topic.eventId };
    const ids = await this.repo.findSimilarQuestionIds(words, from, new Date(), MAX_SIMILAR);
    const previews = new Map(
      (await this.repo.findQuestionPreviews(ids)).map((question) => [question.id, question]),
    );
    return ids.flatMap((id) => {
      const question = previews.get(id);
      if (!question) return [];
      const { event, ...ofTopic } = question.topic;
      const answer = question.answers[0];
      return {
        id,
        summary: question.summary ?? '',
        topic: ofTopic,
        event,
        answer: answer ? excerpt(answer.text) : null,
      };
    });
  }
}

function excerpt(text: string): string {
  const characters = [...text];
  if (characters.length <= EXCERPT_LENGTH) return text;
  return `${characters.slice(0, EXCERPT_LENGTH).join('').trimEnd()}…`;
}
