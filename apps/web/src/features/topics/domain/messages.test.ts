import type { LiveMessageDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { canPostAnonymously, messageRights, sortMessages, upsertMessage } from './messages';

const message = (id: string, changes: Partial<LiveMessageDto> = {}): LiveMessageDto => ({
  id,
  topicId: 'live',
  type: 'QUESTION',
  summary: id,
  text: '',
  isAnonymous: true,
  author: null,
  completedAt: null,
  createdAt: '2027-05-01T10:00:00.000Z',
  numOfUpvotes: 0,
  answeredIn: null,
  isOwn: false,
  hasUpvoted: false,
  hasReported: false,
  ...changes,
});
const DONE = '2027-05-01T11:00:00.000Z';

describe('sortMessages', () => {
  const messages = [
    message('done', { completedAt: DONE, numOfUpvotes: 9 }),
    message('old', { numOfUpvotes: 5, createdAt: '2027-05-01T09:00:00.000Z' }),
    message('new', { numOfUpvotes: 1 }),
  ];
  it('puts what was dealt with last, in both orders', () => {
    expect(sortMessages(messages, 'newest').map(({ id }) => id)).toEqual(['new', 'old', 'done']);
    expect(sortMessages(messages, 'upvotes').map(({ id }) => id)).toEqual(['old', 'new', 'done']);
  });
});

describe('upsertMessage', () => {
  it('keeps what only concerns the user when an event replaces a message', () => {
    const { isOwn, hasUpvoted, hasReported, ...event } = message('a', { numOfUpvotes: 2 });
    const [updated] = upsertMessage([message('a', { isOwn: true, hasUpvoted: true })], event);
    expect(updated).toMatchObject({ isOwn: true, hasUpvoted: true, numOfUpvotes: 2 });
  });
  it('puts a new message first', () => {
    expect(upsertMessage([message('a')], message('b')).map(({ id }) => id)).toEqual(['b', 'a']);
  });
});

describe('messageRights', () => {
  const topic = { canReact: true, archivedAt: null };
  const member = { isModerator: false, isBanned: false };
  const moderator = { isModerator: true, isBanned: false };
  const none = { canComplete: false, canReport: false, canBan: false, canDelete: false };

  it('lets others only report a question', () => {
    expect(messageRights(topic, message('a'), member)).toEqual({ ...none, canReport: true });
  });
  it('lets the author complete and delete it, but not undo that', () => {
    const own = message('a', { isOwn: true });
    expect(messageRights(topic, own, member)).toEqual({
      ...none,
      canComplete: true,
      canDelete: true,
    });
    expect(messageRights(topic, { ...own, completedAt: DONE }, member).canComplete).toBe(false);
    expect(messageRights(topic, own, { ...member, isBanned: true })).toEqual(none);
    expect(messageRights({ ...topic, archivedAt: DONE }, own, member).canDelete).toBe(false);
  });
  it('lets a moderator do everything, except block themselves', () => {
    expect(messageRights(topic, message('a'), moderator)).toEqual({
      canComplete: true,
      canReport: true,
      canBan: true,
      canDelete: true,
    });
    expect(messageRights(topic, message('a', { isOwn: true }), moderator).canBan).toBe(false);
  });
});

it('asks for a name only on questions of a topic that wants names', () => {
  expect(canPostAnonymously({ mustBeSigned: true }, 'QUESTION')).toBe(false);
  expect(canPostAnonymously({ mustBeSigned: true }, 'APPRECIATION')).toBe(true);
  expect(canPostAnonymously({ mustBeSigned: false }, 'QUESTION')).toBe(true);
});
