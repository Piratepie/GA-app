import type { QaOverviewQuestionDto, QaOverviewTopicDto } from '@ga-app/shared';

export interface OverviewFilter {
  search: string;
  categoryId: string;
  /** '' for all questions. */
  status: string;
}

function contains(question: QaOverviewQuestionDto, needle: string): boolean {
  return [question.summary, question.text, ...question.answers.map((answer) => answer.text)].some(
    (text) => text.toLowerCase().includes(needle),
  );
}

/** Keeps the questions that match, and leaves out topics without any. */
export function filterOverview(
  topics: readonly QaOverviewTopicDto[],
  filter: OverviewFilter,
): QaOverviewTopicDto[] {
  const needle = filter.search.trim().toLowerCase();
  return topics
    .filter((topic) => !filter.categoryId || topic.categoryId === filter.categoryId)
    .map((topic) => {
      const isTopicFound = topic.name.toLowerCase().includes(needle);
      return {
        ...topic,
        questions: topic.questions.filter(
          (question) =>
            (isTopicFound || contains(question, needle)) &&
            (!filter.status || (filter.status === 'answered') === question.answers.length > 0),
        ),
      };
    })
    .filter((topic) => topic.questions.length > 0);
}
