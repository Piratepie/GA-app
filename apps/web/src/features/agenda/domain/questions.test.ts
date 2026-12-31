import type { AgendaAmendmentDto, TopicProceduralQuestionDto } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { proceduralQuestions } from './questions';

const at = (hour: number) => `2027-05-01T${hour}:00:00.000Z`;
const onAgenda = (id: string, hour: number, status: AgendaAmendmentDto['status']) =>
  ({ id, status, createdAt: at(hour) }) as AgendaAmendmentDto;
const inTopic = (id: string, hour: number, changes: Partial<TopicProceduralQuestionDto> = {}) =>
  ({
    id,
    createdAt: at(hour),
    completedAt: null,
    isDiscussed: false,
    numOfAnswers: 0,
    ...changes,
  }) as TopicProceduralQuestionDto;

it('puts what waits first, in the order of asking, wherever it was asked', () => {
  const all = proceduralQuestions({
    amendments: [
      onAgenda('accepted', 10, 'ACCEPTED'),
      onAgenda('withdrawn', 11, 'WITHDRAWN'),
      onAgenda('third', 15, 'SUBMITTED'),
    ],
    fromTopics: [
      inTopic('first', 12),
      inTopic('second', 13, { numOfAnswers: 1 }),
      inTopic('completed', 14, { completedAt: at(16), numOfAnswers: 1 }),
      inTopic('last', 16, { isDiscussed: true }),
    ],
  });
  expect(all.map(({ id, state }) => [id, state])).toEqual([
    ['first', 'SUBMITTED'],
    ['second', 'ANSWERED'],
    ['third', 'SUBMITTED'],
    ['last', 'DISCUSSED'],
    ['completed', 'COMPLETED'],
    ['withdrawn', 'WITHDRAWN'],
    ['accepted', 'ACCEPTED'],
  ]);
  expect(all.filter(({ isOpen }) => isOpen)).toHaveLength(4);
});
