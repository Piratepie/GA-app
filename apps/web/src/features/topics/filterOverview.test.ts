import type { QaOverviewQuestionDto, QaOverviewTopicDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { filterOverview } from './filterOverview';

const author = { id: 'a', name: 'Ann', section: '', country: '', avatarUrl: null };
const question = (summary: string, answer?: string): QaOverviewQuestionDto => ({
  id: summary,
  author,
  summary,
  text: '',
  createdAt: '2027-01-01T00:00:00.000Z',
  numOfUpvotes: 0,
  answers: answer ? [{ id: answer, author, text: answer, createdAt: '' }] : [],
});
const topic = (name: string, questions: QaOverviewQuestionDto[]): QaOverviewTopicDto => ({
  id: name,
  name,
  categoryId: `category of ${name}`,
  category: { name: '', color: 'ESNcyan' },
  event: { name: '' },
  subjects: [],
  questions,
});

const topics = [
  topic('Budget', [question('Why more?', 'Higher Fees'), question('Travel?')]),
  topic('Treasurer', [question('Your motivation?')]),
];
const none = { search: '', categoryId: '', status: '' };
const found = (filter: Partial<typeof none>) =>
  filterOverview(topics, { ...none, ...filter }).map((entry) => [
    entry.name,
    entry.questions.map((item) => item.summary),
  ]);

describe('filterOverview', () => {
  it('searches questions, answers and topic names, and drops empty topics', () => {
    expect(found({ search: ' fees ' })).toEqual([['Budget', ['Why more?']]]);
    expect(found({ search: 'budget' })).toEqual([['Budget', ['Why more?', 'Travel?']]]);
    expect(found({ search: 'nothing' })).toEqual([]);
  });

  it('filters on category and on whether there is an answer', () => {
    expect(found({ status: 'answered' })).toEqual([['Budget', ['Why more?']]]);
    expect(found({ status: 'open', categoryId: 'category of Budget' })).toEqual([
      ['Budget', ['Travel?']],
    ]);
  });
});
