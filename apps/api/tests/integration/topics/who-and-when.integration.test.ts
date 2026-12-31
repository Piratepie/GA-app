import { describe, expect, it } from 'vitest';
import { refusal, refusals, useTopicRoom } from '../../setup/topic-room.js';
import { inMinutes } from '../../setup/voting.js';

describe('Topics: who sees them, and when they are open', () => {
  const room = useTopicRoom();

  describe('a topic that is not published', () => {
    it('does not exist for members, and appears by itself at its moment', async () => {
      const { ada, nora } = room;
      const draft = await ada.createWritten({ name: 'Draft', publishedSince: null });
      const later = await ada.createWritten({ name: 'Later', publishedSince: inMinutes(60) });
      for (const topic of [draft, later]) {
        expect(await refusal(nora.topic(topic))).toBe('TOPIC_NOT_FOUND');
        expect(await refusal(nora.posts(topic))).toBe('TOPIC_NOT_FOUND');
        expect(await refusal(nora.ask(topic))).toBe('TOPIC_NOT_FOUND');
        expect(await refusal(nora.saveDraft('QUESTION', topic, 'Hi'))).toBe('TOPIC_NOT_FOUND');
      }
      expect(await nora.topics()).toEqual([]);
      expect(await ada.topics({ sort: 'name' })).toEqual(['Draft', 'Later']);

      room.wait(61);
      expect(await nora.topics()).toEqual(['Later']);
      await nora.ask(later);
    });

    it('stays out of the related topics of members', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten({ name: 'Budget' });
      const draft = await ada.createWritten({ name: 'Secret', publishedSince: null });
      await ada.relate(topic, draft);
      expect(await nora.related(topic)).toEqual([]);
      expect(await ada.related(topic)).toEqual(['Secret']);
    });
  });

  describe('opening and closing', () => {
    it('lets people ask only between the opening and the closing time', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten({
        willOpenAt: inMinutes(30),
        willCloseAt: inMinutes(60),
      });
      expect(await nora.topic(topic)).toMatchObject({ isClosed: true, canPost: false });
      expect(await refusal(nora.ask(topic))).toBe('TOPIC_CLOSED');

      room.wait(31);
      expect(await nora.topic(topic)).toMatchObject({
        isClosed: false,
        canPost: true,
        willOpenAt: null,
      });
      await nora.ask(topic);

      room.wait(30);
      expect(await nora.topic(topic)).toMatchObject({ isClosed: true, canPost: false });
      expect(await refusal(nora.ask(topic))).toBe('TOPIC_CLOSED');
    });

    it('opens a topic at once, or when the chair does', async () => {
      const { ada, nora } = room;
      const live = await ada.prepareLive();
      expect(await refusal(nora.ask(live, 'Hi'))).toBe('TOPIC_CLOSED');
      await ada.manage(live, 'open');
      await nora.ask(live, 'Hi');
      await ada.manage(live, 'close');
      expect(await refusal(nora.ask(live, 'Hi'))).toBe('TOPIC_CLOSED');
      expect(await refusal(nora.thank(live, 'Thanks'))).toBe('TOPIC_CLOSED');
      expect((await ada.createWritten()).isClosed).toBe(false);
    });

    it('opens again without the closing time that has passed, but keeps one that is still to come', async () => {
      const { ada, nora } = room;
      const past = await ada.createWritten({ willCloseAt: inMinutes(5) });
      const future = await ada.createWritten({ willCloseAt: inMinutes(60) });
      await ada.manage(future, 'close');
      room.wait(10);
      expect((await ada.manage(past, 'open')).willCloseAt).toBeNull();
      expect((await ada.manage(future, 'open')).willCloseAt).toBe(future.willCloseAt);
      await nora.ask(past);
    });

    it('tells open screens and followers once, whoever comes first: the clock or the chair', async () => {
      const { ada, nora } = room;
      const byItself = await ada.prepareLive({ willOpenAt: inMinutes(30) });
      await nora.follow(byItself);
      await room.runJobs();
      expect(await nora.news()).toEqual([]);

      room.wait(24 * 60);
      const updates = await nora.watching(byItself, () => room.runJobs());
      expect(updates.map(({ event }) => event)).toEqual(['topic.updated']);
      await room.runJobs();
      expect(await nora.news()).toEqual(['topic.opened']);

      const byHand = await ada.createWritten({ willOpenAt: inMinutes(30) });
      await nora.follow(byHand);
      room.wait(31);
      await ada.manage(byHand, 'open');
      await room.runJobs();
      expect(await nora.news()).toEqual(['topic.opened', 'topic.opened']);

      const bySaving = await ada.createWritten({ willOpenAt: inMinutes(30) });
      await nora.follow(bySaving);
      room.wait(31);
      await ada.change(bySaving, { willOpenAt: null });
      await room.runJobs();
      expect(await nora.news()).toHaveLength(3);
    });

    it('tells followers when the chair opens or closes a topic, but not when nothing changes', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten();
      await nora.follow(topic);
      await ada.manage(topic, 'open');
      expect(await nora.news()).toEqual([]);
      await ada.manage(topic, 'close');
      await ada.manage(topic, 'close');
      expect(await nora.news()).toEqual(['topic.closed']);
      await ada.manage(topic, 'open');
      expect((await nora.news()).sort()).toEqual(['topic.closed', 'topic.opened']);
    });

    it('tells open screens when a topic closes by itself', async () => {
      const topic = await room.ada.createWritten({ willCloseAt: inMinutes(1) });
      room.wait(2);
      const updates = await room.nora.watching(topic, () => room.runJobs());
      expect(updates.map(({ event }) => event)).toEqual(['topic.updated']);
      expect((await room.nora.topic(topic)).isClosed).toBe(true);
    });

    it('announces nothing about a topic that opened and closed while the server was down', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten({
        willOpenAt: inMinutes(10),
        willCloseAt: inMinutes(20),
      });
      await nora.follow(topic);
      room.wait(60);
      await room.runJobs();
      expect(await nora.topic(topic)).toMatchObject({ isClosed: true, willOpenAt: null });
      expect(await nora.news()).toEqual([]);
    });

    it('forgets the plan when the chair opens, closes or archives the topic by hand', async () => {
      const { ada } = room;
      for (const [action, isClosed] of [
        ['open', false],
        ['close', true],
        ['archive', true],
      ] as const) {
        const topic = await ada.createWritten({ willOpenAt: inMinutes(30) });
        expect((await ada.manage(topic, action)).willOpenAt).toBeNull();
        room.wait(60);
        await room.runJobs();
        expect(await ada.topic(topic)).toMatchObject({ isClosed, willOpenAt: null });
      }
    });

    it('waits or opens at once when the plan is taken away, as the form says', async () => {
      const { ada } = room;
      const live = await ada.prepareLive({ willOpenAt: inMinutes(30) });
      const written = await ada.createWritten({ willOpenAt: inMinutes(30) });
      expect((await ada.change(live, { willOpenAt: null, opensByHand: true })).isClosed).toBe(true);
      expect((await ada.change(written, { willOpenAt: null })).isClosed).toBe(false);
      // Before anybody could see it, the choice can still change
      const draft = await ada.prepareLive({ publishedSince: null });
      expect((await ada.change(draft, { opensByHand: false })).isClosed).toBe(false);
      expect((await ada.change(draft, { opensByHand: true })).isClosed).toBe(true);
    });

    it('does not reopen a topic from a form that was open while the moment passed', async () => {
      const topic = await room.ada.createWritten();
      await room.ada.manage(topic, 'close');
      const saved = await room.ada.change(topic, { willOpenAt: inMinutes(-1) });
      expect(saved.isClosed).toBe(true);
    });

    it('waits with the news while topics are switched off', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten({ willOpenAt: inMinutes(30) });
      await nora.follow(topic);
      const switchTopics = (hideQATopics: boolean) =>
        ada.call('PATCH', '/configurations', { hideQATopics });
      await switchTopics(true);
      expect(await refusal(nora.topic(topic))).toBe('MODULE_DISABLED');
      room.wait(31);
      await room.runJobs();
      expect(await nora.news()).toEqual([]);
      await switchTopics(false);
      await room.runJobs();
      expect(await nora.news()).toEqual(['topic.opened']);
    });
  });

  describe('an archived topic', () => {
    it('can still be read, but nobody changes anything in it', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten({ name: 'Old' });
      const question = await nora.ask(topic);
      const answer = await marco.answer(question);
      const open = await nora.ask(topic, 'Without an answer');
      await ada.manage(topic, 'archive');

      expect(await nora.topic(topic)).toMatchObject({
        canPost: false,
        canReact: false,
        canAnswer: false,
      });
      expect(await nora.posts(topic)).toHaveLength(2);
      expect(await refusal(nora.ask(topic))).toBe('TOPIC_CLOSED');
      expect(await refusal(nora.edit(open, { summary: 'Changed' }))).toBe('TOPIC_CLOSED');
      expect(await refusal(nora.react(question))).toBe('TOPIC_CLOSED');
      expect(await refusal(nora.react(answer))).toBe('TOPIC_CLOSED');
      expect(await refusal(marco.answer(open))).toBe('CANNOT_ANSWER');
      expect(await refusal(marco.edit(answer, { text: 'Changed' }))).toBe('CANNOT_ANSWER');
      expect(await refusal(ada.deletePost(answer))).toBe('CANNOT_ANSWER');
      expect(await refusal(ada.manage(topic, 'open'))).toBe('TOPIC_ARCHIVED');
      expect(await nora.topics()).toEqual([]);
      expect(await nora.topics({ archived: 'true' })).toEqual(['Old']);

      expect(await ada.manage(topic, 'unarchive')).toMatchObject({ isClosed: true });
      await ada.manage(topic, 'open');
      await nora.ask(topic);
    });

    it('keeps what members posted on the wall, while the chair can still remove it', async () => {
      const { ada, nora, sam } = room;
      const live = await ada.openLive();
      const [first, second] = [await nora.ask(live, 'First'), await nora.ask(live, 'Second')];
      await ada.manage(live, 'archive');
      expect(await refusal(nora.deletePost(first))).toBe('TOPIC_ARCHIVED');
      expect(await refusal(nora.react(first))).toBe('TOPIC_CLOSED');
      expect(await refusal(sam.markDouble(second, first))).toBe('TOPIC_ARCHIVED');
      expect(await refusal(nora.act(second, 'mark-complete'))).toBe('TOPIC_ARCHIVED');
      expect(await refusal(ada.act(second, 'discuss'))).toBe('TOPIC_ARCHIVED');
      await ada.deletePost(first);
      expect((await nora.posts(live)).map(({ summary }) => summary)).toEqual(['Second']);
    });
  });

  describe('somebody who is blocked', () => {
    it('reads everything and takes part in nothing', async () => {
      const { ada, nora, marco, bram } = room;
      const topic = await ada.createWritten({
        subjects: [
          { type: 'USER', userId: 'delegate_it' },
          { type: 'USER', userId: 'banned_user' },
        ],
      });
      const live = await ada.openLive();
      const question = await nora.ask(topic);
      const answer = await marco.answer(question);
      const message = await nora.ask(live, 'Hi');

      expect(await bram.topic(topic)).toMatchObject({
        canPost: false,
        canReact: false,
        canAnswer: false,
      });
      expect(await bram.posts(topic)).toHaveLength(1);
      expect(await bram.posts(live)).toHaveLength(1);
      expect(
        await refusals([
          bram.ask(topic),
          bram.answer(question),
          bram.react(question),
          bram.react(answer),
          bram.ask(live, 'Hi'),
          bram.thank(live, 'Hi', true),
          bram.react(message),
        ]),
      ).toEqual(['USER_BANNED']);
    });
  });

  describe('managing topics', () => {
    it('is only for administrators', async () => {
      const { ada, nora, marco, sam } = room;
      const topic = await ada.createWritten();
      const other = await ada.createWritten();
      for (const person of [nora, marco, sam]) {
        expect(
          await refusals([
            person.createWritten(),
            person.change(topic, { name: 'Mine' }),
            person.manage(topic, 'close'),
            person.manage(topic, 'archive'),
            person.manage(topic, 'duplicate'),
            person.relate(topic, other),
            person.deleteTopic(topic),
          ]),
        ).toEqual(['FORBIDDEN']);
      }
      expect(await nora.topic(topic)).toMatchObject({ name: topic.name, isClosed: false });
    });

    it('refuses a topic that makes no sense', async () => {
      const { ada } = room;
      const topic = await ada.createWritten();
      const live = await ada.prepareLive();
      const planned = await ada.createWritten({
        willOpenAt: inMinutes(30),
        willCloseAt: inMinutes(60),
      });
      const refused = {
        noSubject: ada.createWritten({ subjects: [] }),
        noSubjectLeft: ada.change(topic, { subjects: [] }),
        nobodyAnswersInTheRoom: ada.prepareLive({ subjects: [] }),
        noName: ada.createWritten({ name: ' ' }),
        noEvent: ada.createWritten({ eventId: 'nothing' }),
        answersCloseFirst: ada.createWritten({
          willCloseAt: inMinutes(60),
          acceptAnswersUntil: inMinutes(30),
        }),
        closesFirst: ada.createWritten({ willOpenAt: inMinutes(60), willCloseAt: inMinutes(30) }),
        openedInPast: ada.change(live, { willOpenAt: inMinutes(-5), opensByHand: true }),
        relatedToItself: ada.relate(topic, topic),
        relatedToNothing: ada.relate(topic, { id: 'nothing' }),
        answersCloseFirstLater: ada.change(planned, { acceptAnswersUntil: inMinutes(50) }),
        closesFirstLater: ada.change(planned, { willCloseAt: inMinutes(20) }),
      };
      const reasons = Object.entries(refused).map(async ([name, action]) => [
        name,
        await refusal(action),
      ]);
      expect(Object.fromEntries(await Promise.all(reasons))).toEqual({
        noSubject: 'SUBJECT_REQUIRED',
        noSubjectLeft: 'SUBJECT_REQUIRED',
        nobodyAnswersInTheRoom: 'SUBJECT_REQUIRED',
        noName: 'VALIDATION_ERROR',
        noEvent: 'CATEGORY_OR_EVENT_NOT_FOUND',
        answersCloseFirst: 'INVALID_DATES',
        closesFirst: 'OPENS_AFTER_CLOSING',
        openedInPast: 'OPENING_IN_PAST',
        relatedToItself: 'INVALID_RELATED_TOPIC',
        relatedToNothing: 'TOPIC_NOT_FOUND',
        answersCloseFirstLater: 'INVALID_DATES',
        closesFirstLater: 'OPENS_AFTER_CLOSING',
      });
    });

    it('changes only what was sent, and tells followers when the text changed', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten({ content: '<p>Body</p>' });
      await nora.follow(topic);
      expect(await ada.change(topic, { willCloseAt: inMinutes(60) })).toMatchObject({
        name: topic.name,
        content: '<p>Body</p>',
        publishedSince: topic.publishedSince,
        subjects: topic.subjects,
      });
      expect(await nora.news()).toEqual([]);
      const updates = await nora.watching(topic, () =>
        ada.change(topic, { willCloseAt: inMinutes(90) }),
      );
      expect(updates.map(({ event }) => event)).toEqual(['topic.updated']);
      const changed = await ada.change(topic, { content: '<p>New</p><script>x()</script>' });
      expect(changed.content).toBe('<p>New</p>');
      expect(await nora.news()).toEqual(['topic.changed']);
      await ada.change(topic, { publishedSince: null });
      await ada.change(topic, { name: 'Only for the board' });
      expect(await nora.news()).toEqual(['topic.changed']);
    });

    it('removes everything from the text that could run or follow people', async () => {
      const { content } = await room.ada.createWritten({
        content:
          '<p onclick="x()">Hi</p><script>x()</script><iframe src="https://a.example"></iframe>' +
          '<img src="https://tracker.example/a.png"><img src="/api/v1/media/images/abc">' +
          '<a href="javascript:x()">Link</a>',
      });
      expect(content).not.toMatch(/onclick|script|iframe|tracker/);
      expect(content).toContain('<p>Hi</p>');
      expect(content).toContain('/api/v1/media/images/abc');
      expect(content).toContain('Link');
    });

    it('copies the setup into a new draft, without what people wrote and without dates', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten({ content: '<p>Body</p>', willCloseAt: inMinutes(60) });
      await nora.ask(topic);
      const copy = await ada.manage(topic, 'duplicate');
      expect(copy).toMatchObject({
        name: `${topic.name} (copy)`,
        content: '<p>Body</p>',
        isDraft: true,
        willCloseAt: null,
        numOfQuestions: 0,
        subjects: topic.subjects,
      });
      expect(await ada.posts(copy)).toEqual([]);
      const live = await ada.prepareLive({ mustBeSigned: false, appreciations: true });
      expect(await ada.manage(live, 'duplicate')).toMatchObject({
        mustBeSigned: false,
        appreciations: true,
        isClosed: true,
      });
    });

    it('has documents that everybody can open, and a new one is news', async () => {
      const { ada, nora } = room;
      const [plan, budget] = [await ada.upload('Plan'), await ada.upload('Budget')];
      const topic = await ada.createWritten({ attachments: [plan] });
      await nora.follow(topic);
      const [link] = (await nora.topic(topic)).attachments;
      expect(link).toMatchObject({ label: 'Plan', extension: 'pdf' });
      expect(await nora.canDownload(link?.url ?? '')).toBe(true);
      await ada.change(topic, { attachments: [budget, plan] });
      const labels = async (id: string) =>
        (await ada.topic({ id })).attachments.map(({ label }) => label);
      expect(await labels(topic.id)).toEqual(['Budget', 'Plan']);
      expect(await nora.news()).toEqual(['topic.changed']);
      expect(await labels((await ada.manage(topic, 'duplicate')).id)).toEqual(['Budget', 'Plan']);
    });

    it('shows the address of the people it is about to administrators only', async () => {
      const { ada, nora } = room;
      const subject = { type: 'SECTION' as const, name: 'ESN Leiden', email: 'board@esn.example' };
      const topic = await ada.createWritten({ subjects: [subject] });
      expect(topic.subjects).toMatchObject([subject]);
      expect((await nora.topic(topic)).subjects).toMatchObject([{ ...subject, email: null }]);
      // A person has the address of their account
      expect((await ada.createWritten()).subjects[0]?.email).toBe('delegate.it@esn.it');
    });

    it('takes the typed name of somebody who never signed in, but never renames an account', async () => {
      const { ada } = room;
      const about = async (userId: string, name = '') => {
        const email = name ? 'typed@esn.example' : null;
        const topic = await ada.createWritten({
          subjects: [{ type: 'USER', userId, name, email }],
        });
        return topic.subjects[0];
      };
      expect(await about('new.person', 'Anna Maria Rossi')).toMatchObject({
        name: 'Anna Maria Rossi',
        email: 'typed@esn.example',
      });
      expect(await ada.findPeople('rossi')).toEqual(['Anna Maria Rossi']);
      // The next topic knows it already, and a mistake in it can be corrected.
      expect((await about('new.person'))?.name).toBe('Anna Maria Rossi');
      expect((await about('new.person', 'Anna Rossi'))?.name).toBe('Anna Rossi');
      const marco = (await about('delegate_it'))?.name;
      expect((await about('delegate_it', 'Somebody Else'))?.name).toBe(marco);
    });

    it('gives a badge to the person it is about, once members can see it', async () => {
      const { ada, marco } = room;
      const topic = await ada.createWritten({ publishedSince: null });
      const planned = await ada.createWritten({
        publishedSince: inMinutes(10),
        subjects: [{ type: 'USER', userId: 'scrutineer' }],
      });
      expect(await marco.badges()).not.toContain('RISING_STAR');
      await ada.change(topic, { publishedSince: inMinutes(0) });
      expect(await marco.badges()).toContain('RISING_STAR');

      await room.runJobs();
      expect(await room.sam.badges()).not.toContain('RISING_STAR');
      room.wait(11);
      await room.runJobs();
      expect(await room.sam.badges()).toContain('RISING_STAR');
      expect((await ada.topic(planned)).isDraft).toBe(false);
    });

    it('links two topics in both directions, until one unlinks or disappears', async () => {
      const { ada, nora } = room;
      const [a, b, c] = [
        await ada.createWritten({ name: 'A' }),
        await ada.createWritten({ name: 'B' }),
        await ada.createWritten({ name: 'C' }),
      ];
      await ada.relate(a, b);
      await ada.relate(c, a);
      expect((await nora.related(a)).sort()).toEqual(['B', 'C']);
      expect(await nora.related(b)).toEqual(['A']);
      await ada.unrelate(b, a);
      expect(await nora.related(a)).toEqual(['C']);
      await ada.deleteTopic(c);
      expect(await nora.related(a)).toEqual([]);
    });

    it('deletes a topic with everything in it, and nothing of another topic', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten();
      const other = await ada.createWritten({ name: 'Other' });
      await nora.follow(topic);
      const question = await nora.ask(topic);
      await marco.react(await marco.answer(question));
      expect(await nora.news()).toEqual(['topic.answer']);
      await nora.saveDraft('QUESTION', topic, 'Gone');
      await marco.saveDraft('ANSWER', question, 'Gone too');
      await nora.saveDraft('QUESTION', other, 'Stays');

      const updates = await nora.watching(topic, () => ada.deleteTopic(topic));
      expect(updates.map(({ event }) => event)).toEqual(['topic.deleted']);
      expect(await refusal(nora.topic(topic))).toBe('TOPIC_NOT_FOUND');
      expect(await nora.drafts()).toEqual(['Stays']);
      expect(await nora.news()).toEqual([]);
      expect(await marco.drafts()).toEqual([]);
      expect(await nora.topics()).toEqual(['Other']);
    });
  });

  describe('finding topics', () => {
    it('searches titles and texts by word, other form of a word and part of a title', async () => {
      const { ada, nora } = room;
      await ada.createWritten({ name: 'Climate plan', content: '<p>Our sustainability goals</p>' });
      await ada.createWritten({ name: 'Vereinsordnung 100%' });
      expect(await nora.topics({ search: 'sustainable' })).toEqual(['Climate plan']);
      expect(await nora.topics({ search: 'ordnung' })).toEqual(['Vereinsordnung 100%']);
      expect(await nora.topics({ search: '0%' })).toEqual(['Vereinsordnung 100%']);
      expect(await nora.topics({ search: '"; DROP TABLE topics; --' })).toEqual([]);
    });

    it('filters and sorts, and shows every topic once over the pages', async () => {
      const { ada, nora } = room;
      for (const name of ['C', 'A', 'B']) await ada.createWritten({ name });
      await ada.openLive({ name: 'Live' });
      expect(await nora.topics({ sort: 'name' })).toEqual(['A', 'B', 'C', 'Live']);
      expect(await nora.topics({ sort: 'oldest' })).toEqual(['C', 'A', 'B', 'Live']);
      expect(await nora.topics({ sort: 'newest' })).toEqual(['Live', 'B', 'A', 'C']);
      expect(await nora.topics({ type: 'LIVE' })).toEqual(['Live']);
      expect(await nora.topics({ eventId: room.eventId, type: 'STANDARD' })).toHaveLength(3);
      expect(await nora.topics({ eventId: 'other' })).toEqual([]);
      const pages = [
        await nora.topics({ sort: 'name', pageSize: '3', page: '1' }),
        await nora.topics({ sort: 'name', pageSize: '3', page: '2' }),
      ];
      expect(pages).toEqual([['A', 'B', 'C'], ['Live']]);
    });
  });
});
