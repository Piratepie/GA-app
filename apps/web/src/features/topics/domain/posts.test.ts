import type { PostDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import {
  canPostAnonymously,
  POST_ORDERS,
  possibleOriginals,
  postRights,
  questionCounts,
  questionNumber,
  sortPosts,
  withoutPost,
  withPost,
} from './posts';

const post = (id: string, changes: Partial<PostDto> = {}): PostDto => ({
  id,
  topicId: 'topic',
  parentId: null,
  kind: 'QUESTION',
  summary: id,
  text: '',
  author: null,
  completedAt: null,
  isProcedural: false,
  isDiscussed: false,
  createdAt: '2027-05-01T10:00:00.000Z',
  updatedAt: '2027-05-01T10:00:00.000Z',
  numOfReactions: 0,
  sameAs: null,
  answers: [],
  isOwn: false,
  hasReacted: false,
  ...changes,
});
const DONE = '2027-05-01T11:00:00.000Z';
const {
  isProcedural: _p,
  isDiscussed: _d,
  completedAt: _c,
  sameAs: _s,
  answers: _a,
  ...common
} = post('answer');
const answer = { ...common, kind: 'ANSWER' as const, parentId: 'a', summary: null, text: 'So' };

describe('sortPosts', () => {
  const posts = [
    post('done', { completedAt: DONE, numOfReactions: 9 }),
    post('old', {
      numOfReactions: 5,
      createdAt: '2027-05-01T09:00:00.000Z',
      answers: [{ ...answer, createdAt: DONE }],
    }),
    post('new', { numOfReactions: 1 }),
  ];
  const ids = (order: Parameters<typeof sortPosts>[1]) =>
    sortPosts(posts, order).map(({ id }) => id);
  it('puts an open question about the procedure before the others, in every order', () => {
    const isProcedural = true;
    const all = [...posts, post('vote', { isProcedural, createdAt: '2027-05-01T08:00:00.000Z' })];
    for (const order of POST_ORDERS) expect(sortPosts(all, order)[0]?.id).toBe('vote');
    const handled = post('vote', { isProcedural, completedAt: DONE });
    expect(sortPosts([handled, ...posts], 'newest')[0]?.id).toBe('new');
  });
  it('puts the question that is discussed first', () => {
    const discussed = post('now', { isDiscussed: true, createdAt: '2027-05-01T08:00:00.000Z' });
    expect(sortPosts([...posts, discussed], 'upvotes')[0]?.id).toBe('now');
  });
  it('puts what was dealt with last, in every order', () => {
    expect(ids('newest')).toEqual(['new', 'old', 'done']);
    expect(ids('upvotes')).toEqual(['old', 'new', 'done']);
    expect(ids('oldest')).toEqual(['old', 'new', 'done']);
    expect(ids('activity')).toEqual(['old', 'new', 'done']);
  });
});

describe('what an event changes on the screen', () => {
  it('keeps what only concerns the user when a post is replaced', () => {
    const { isOwn, hasReacted, ...event } = post('a', { numOfReactions: 2 });
    const [updated] = withPost([post('a', { isOwn: true, hasReacted: true })], event);
    expect(updated).toMatchObject({ isOwn: true, hasReacted: true, numOfReactions: 2 });
  });
  it('puts a new question first, and an answer with its question', () => {
    const { isOwn, hasReacted, ...event } = post('answer', { ...answer, numOfReactions: 1 });
    const asked = withPost([post('b')], post('a'));
    expect(asked.map(({ id }) => id)).toEqual(['a', 'b']);
    const answered = withPost(asked, event);
    expect(answered.map(({ answers }) => answers.length)).toEqual([1, 0]);
    const clapped = withPost(answered, { ...event, hasReacted: true });
    expect(withPost(clapped, event)[0]?.answers).toMatchObject([{ text: 'So', hasReacted: true }]);
    expect(withoutPost(answered, 'answer')).toEqual(asked);
    expect(withoutPost(answered, 'a').map(({ id }) => id)).toEqual(['b']);
  });
});

describe('possibleOriginals', () => {
  it('puts the question with the same words first, and leaves out itself and other doubles', () => {
    const asked = post('a', { summary: 'Why does the membership fee go up?' });
    const topic = { id: 'topic', name: 'Topic' };
    const others = [
      post('b', { summary: 'Where do we meet?', numOfReactions: 5 }),
      post('c', { summary: 'Membership fee: why?' }),
      post('d', { summary: 'The fee', sameAs: { id: 'c', summary: 'C', topic } }),
    ];
    expect(possibleOriginals(asked, [asked, ...others]).map(({ id }) => id)).toEqual(['c', 'b']);
  });
});

describe('postRights', () => {
  const topic = { archivedAt: null, isClosed: false, canAnswer: false };
  const archived = { ...topic, archivedAt: DONE, isClosed: true };
  const member = { isManager: false, isReviewer: false, isBanned: false };
  const scrutineer = { ...member, isReviewer: true };
  const manager = { ...scrutineer, isManager: true };
  /** The buttons that are there. */
  const rights = (...input: Parameters<typeof postRights>) =>
    Object.entries(postRights(...input)).flatMap(([right, isOn]) => (isOn ? [right] : []));

  it('lets others only read, and a scrutineer only mark double questions', () => {
    expect(rights(topic, post('a'), member)).toEqual([]);
    expect(rights({ ...topic, canAnswer: true }, post('a'), member)).toEqual(['canAnswer']);
    expect(rights(topic, post('a'), scrutineer)).toEqual(['canMarkDuplicate']);
    const sameAs = { id: 'b', summary: 'B', topic: { id: 'topic', name: 'Topic' } };
    const double = post('a', { completedAt: DONE, sameAs });
    expect(rights(topic, double, scrutineer)).toEqual(['canUnmarkDuplicate']);
    expect(rights(archived, post('a'), scrutineer)).toEqual([]);
  });
  it('lets the author change, complete and delete it, until there is an answer', () => {
    const own = post('a', { isOwn: true });
    expect(rights(topic, own, member)).toEqual(['canEdit', 'canComplete', 'canDelete']);
    expect(rights(topic, { ...own, answers: [answer] }, member)).toEqual(['canComplete']);
    expect(rights(topic, { ...own, completedAt: DONE }, member)).toEqual(['canDelete']);
    expect(rights(topic, own, { ...member, isBanned: true })).toEqual([]);
    expect(rights(archived, own, member)).toEqual([]);
  });
  it('lets people put away an appreciation too, but not change it', () => {
    const thanks = post('a', { kind: 'APPRECIATION', summary: null });
    expect(rights(topic, { ...thanks, isOwn: true }, member)).toEqual(['canComplete', 'canDelete']);
    expect(rights(topic, thanks, manager)).toEqual(['canComplete', 'canBan', 'canDelete']);
    expect(rights(topic, thanks, scrutineer)).toEqual([]);
  });
  it('lets a moderator delete everything, but not block themselves', () => {
    const answered = post('a', { answers: [answer] });
    expect(rights(topic, answered, manager)).toEqual([
      'canComplete',
      'canDiscuss',
      'canMarkDuplicate',
      'canBan',
      'canDelete',
    ]);
    expect(rights(topic, post('a', { isOwn: true }), manager)).not.toContain('canBan');
  });
});

it('only lets an appreciation go without a name, if the topic allows it', () => {
  expect(canPostAnonymously({ mustBeSigned: true }, 'APPRECIATION')).toBe(false);
  expect(canPostAnonymously({ mustBeSigned: false }, 'QUESTION')).toBe(false);
  expect(canPostAnonymously({ mustBeSigned: false }, 'APPRECIATION')).toBe(true);
});

const by = (id: string) => ({ id, name: id, section: '', country: '', avatarUrl: null });

it('counts the questions of each person, and nothing without a name', () => {
  const counts = questionCounts([
    post('a', { author: by('nora') }),
    post('b', { author: by('nora'), completedAt: DONE }),
    post('c', { author: by('nora'), kind: 'APPRECIATION' }),
    post('d', { author: by('marco') }),
    post('e'),
    post('f', { author: by('#former-member') }),
  ]);
  expect([...counts]).toEqual([
    ['nora', 2],
    ['marco', 1],
  ]);
});

it('says which question of its author a question is, also after others were completed', () => {
  const at = (hour: number) => `2027-05-01T${hour}:00:00.000Z`;
  const second = post('b', { author: by('nora'), createdAt: at(12) });
  const all = [
    post('c', { author: by('nora'), createdAt: at(13) }),
    second,
    post('thanks', { author: by('nora'), kind: 'APPRECIATION', createdAt: at(11) }),
    post('other', { author: by('marco'), createdAt: at(11) }),
    post('a', { author: by('nora'), completedAt: DONE, createdAt: at(10) }),
  ];
  expect(questionNumber(all, second)).toBe(2);
});
