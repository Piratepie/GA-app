import type { LiveMessageDto, LiveMessageReportDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { groupReports } from './groupReports';

const message = (id: string, completedAt: string | null = null): LiveMessageDto => ({
  id,
  topicId: 'live',
  type: 'QUESTION',
  summary: id,
  text: '',
  isAnonymous: true,
  author: null,
  completedAt,
  createdAt: '2027-05-01T10:00:00.000Z',
  numOfUpvotes: 0,
  answeredIn: null,
  isOwn: false,
  hasUpvoted: false,
  hasReported: false,
});

const report = (id: string, messageId: string, questionId?: string): LiveMessageReportDto => ({
  id,
  messageId,
  reporter: { id, name: id, avatarUrl: null, section: '', country: '' },
  question: questionId
    ? { id: questionId, summary: questionId, topic: { id: 'budget', name: 'Budget' } }
    : null,
  note: questionId ? '' : 'On Friday',
  createdAt: '2027-05-01T10:00:00.000Z',
});

const ids = (groups: ReturnType<typeof groupReports>) =>
  groups.map((group) => [
    group.message.id,
    group.places.map((place) => place.map((item) => item.id)),
  ]);

describe('groupReports', () => {
  it('puts reports that point at the same answer together', () => {
    const reports = [
      report('a', 'fees', 'q1'),
      report('b', 'venue'),
      report('c', 'fees', 'q1'),
      report('d', 'fees', 'q2'),
      report('e', 'venue'),
    ];
    expect(ids(groupReports(reports, [message('venue'), message('fees')]))).toEqual([
      ['fees', [['a', 'c'], ['d']]],
      ['venue', [['b'], ['e']]],
    ]);
  });

  it('leaves out questions that were completed or deleted in the meantime', () => {
    const reports = [report('a', 'done'), report('b', 'deleted')];
    expect(groupReports(reports, [message('done', '2027-05-01T11:00:00.000Z')])).toEqual([]);
  });
});
