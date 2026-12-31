import type { TopicSummaryDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { selectionActions, topicMoment } from './topic';

const topic = {
  publishedSince: '2026-01-01T09:00:00.000Z',
  willOpenAt: null,
  willCloseAt: null,
  closedAt: null,
  isDraft: false,
  isClosed: false,
} as TopicSummaryDto;

describe('topicMoment', () => {
  it('shows what happens next, or else what happened last', () => {
    const at = '2026-01-05T09:00:00.000Z';
    expect(topicMoment(topic)?.kind).toBe('published');
    expect(topicMoment({ ...topic, willCloseAt: at })).toMatchObject({ kind: 'closes', at });
    expect(topicMoment({ ...topic, isClosed: true, willOpenAt: at })?.kind).toBe('opens');
    expect(topicMoment({ ...topic, isClosed: true, closedAt: at })?.kind).toBe('closed');
    expect(topicMoment({ ...topic, isDraft: true })?.kind).toBe('publishes');
  });

  it('has nothing to show for a draft without a date', () => {
    expect(topicMoment({ ...topic, isDraft: true, publishedSince: null })).toBeNull();
  });
});

it('offers for selected topics only what does something', () => {
  const at = '2026-01-05T09:00:00.000Z';
  const open = { ...topic, id: 'open', archivedAt: null };
  const closed = { ...topic, id: 'closed', isClosed: true, archivedAt: null };
  const archived = { ...topic, id: 'archived', isClosed: true, archivedAt: at };
  expect(selectionActions([open, closed, archived])).toEqual({
    open: ['closed'],
    close: ['open'],
    archive: ['open', 'closed'],
    unarchive: ['archived'],
  });
});
