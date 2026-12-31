import type { TopicSummaryDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { nextSort } from '@/lib/sort';
import { isOpenOrPlanned, shownTopics, type TopicSort, topicStatus } from './topic';

const topic = (changes: Partial<TopicSummaryDto>) =>
  ({
    name: 'Budget',
    type: 'STANDARD',
    categoryId: 'finance',
    archivedAt: null,
    publishedSince: null,
    willOpenAt: null,
    isDraft: false,
    isClosed: false,
    ...changes,
  }) as TopicSummaryDto;
const all = { name: '', categoryId: '', state: '' };

it('names the state people see', () => {
  expect(topicStatus(topic({}))).toBe('open');
  expect(topicStatus(topic({ isClosed: true }))).toBe('closed');
  expect(topicStatus(topic({ isClosed: true, willOpenAt: 'later' }))).toBe('notOpenYet');
  expect(topicStatus(topic({ isDraft: true }))).toBe('draft');
  expect(topicStatus(topic({ isDraft: true, publishedSince: 'later' }))).toBe('scheduled');
  expect(topicStatus(topic({ isClosed: true, archivedAt: 'before' }))).toBe('archived');
});

it('knows in which ones people can take part, now or later', () => {
  expect(isOpenOrPlanned(topic({}))).toBe(true);
  expect(isOpenOrPlanned(topic({ isClosed: true, willOpenAt: 'later' }))).toBe(true);
  expect(isOpenOrPlanned(topic({ isClosed: true }))).toBe(false);
  expect(isOpenOrPlanned(topic({ isDraft: true }))).toBe(false);
});

it('puts what is live first and what is closed last', () => {
  const topics = [
    topic({ name: 'Closed', isClosed: true }),
    topic({ name: 'Written' }),
    topic({ name: 'Live', type: 'LIVE' }),
  ];
  expect(shownTopics(topics, all).map(({ name }) => name)).toEqual(['Live', 'Written', 'Closed']);
});

it('filters on the name, the category and whether it is open', () => {
  const topics = [topic({}), topic({ name: 'Elections', categoryId: 'people', isClosed: true })];
  const names = (filter: Partial<typeof all>) =>
    shownTopics(topics, { ...all, ...filter }).map(({ name }) => name);
  expect(names({ name: ' budg' })).toEqual(['Budget']);
  expect(names({ categoryId: 'people' })).toEqual(['Elections']);
  expect(names({ state: 'open' })).toEqual(['Budget']);
  expect(names({ state: 'other' })).toEqual(['Elections']);
});

it('sorts on a column, up, then down, and then as usual again', () => {
  const topics = [
    topic({ name: 'Two', numOfQuestions: 2, isClosed: true }),
    topic({ name: 'Ten', numOfQuestions: 10 }),
  ];
  const names = (sort: TopicSort | null) =>
    shownTopics(topics, { ...all, sort }).map(({ name }) => name);
  const up = nextSort<TopicSort['by']>(null, 'questions');
  const down = nextSort(up, 'questions');
  expect(names(up)).toEqual(['Two', 'Ten']);
  expect(names(down)).toEqual(['Ten', 'Two']);
  expect(nextSort(down, 'questions')).toBeNull();
  expect(nextSort(down, 'name')).toEqual({ by: 'name', direction: 'up' });
});
