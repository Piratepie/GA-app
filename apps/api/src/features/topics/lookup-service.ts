import type { CategoryColor, QaOverviewDto } from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toUserSummary } from '../../core/db/users.js';
import type { TopicsRepository } from './repository.js';

/**
 * Finds what was already asked and answered in writing, across topics. Drafts are left out for
 * administrators too, because they print and share the overview.
 */
export class QuestionLookupService {
  constructor(private readonly repo: TopicsRepository) {}

  async overview(filter: { eventId?: string; archived: boolean }): Promise<QaOverviewDto> {
    const rows = await this.repo.listOverview({
      publishedSince: { lte: new Date() },
      archivedAt: filter.archived ? { not: null } : null,
      ...(filter.eventId ? { eventId: filter.eventId } : {}),
    });
    return {
      topics: rows.map(({ subjects, questions, category, ...topic }) => ({
        ...topic,
        category: { name: category.name, color: category.color as CategoryColor },
        subjects: subjects.map((subject) => subject.name),
        questions: questions.map(({ _count, author, createdAt, answers, ...question }) => ({
          ...question,
          author: toUserSummary(author),
          createdAt: iso(createdAt),
          numOfUpvotes: _count.upvotes,
          answers: answers.map((answer) => ({
            id: answer.id,
            author: toUserSummary(answer.author),
            text: answer.text,
            createdAt: iso(answer.createdAt),
          })),
        })),
      })),
    };
  }
}
