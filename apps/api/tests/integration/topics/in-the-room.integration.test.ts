import { describe, expect, it } from 'vitest';
import { type Person, refusal, refusals, useTopicRoom } from '../../setup/topic-room.js';
import { inMinutes } from '../../setup/voting.js';

const DAY = 24 * 60;

describe('Topics: questions and appreciations in the room', () => {
  const room = useTopicRoom();

  describe('posting', () => {
    it('reaches every open screen at once, with the name of who asks', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      const updates = await marco.watching(live, async () => {
        const question = await nora.ask(live, 'Budget?', 'How much?');
        await marco.react(question);
        await nora.deletePost(question);
      });
      expect(updates.map(({ event }) => event)).toEqual([
        'post.saved',
        'post.saved',
        'post.deleted',
      ]);
      expect(updates[0]?.data).toContain('Budget?');
      expect(updates[0]?.data).toContain('How much?');
      expect(updates[0]?.data).toContain('Nora Delegate');
    });

    it('needs a summary for a question and a text for an appreciation', async () => {
      const { ada, nora } = room;
      const live = await ada.openLive();
      expect(
        await refusals([
          nora.ask(live, ' '),
          nora.ask(live, 'x'.repeat(101)),
          nora.thank(live, ' '),
          nora.thank(live, 'x'.repeat(501)),
        ]),
      ).toEqual(['VALIDATION_ERROR']);
      await nora.ask(live, 'x'.repeat(100));
      await nora.thank(live, 'x'.repeat(500));
      expect(await nora.posts(live)).toHaveLength(2);
      expect((await nora.topic(live)).numOfQuestions).toBe(1);
    });

    it('lets confirmed delegates of the event ask about the procedure, and nobody else', async () => {
      const { ada, nora, marco, bram } = room;
      const live = await ada.openLive();
      const no = 'NO_RIGHT_TO_PROPOSE';
      expect((await nora.topic(live)).canAskProcedural).toBe(false);
      expect(await refusal(nora.askProcedural(live))).toBe(no);
      expect(await refusal(bram.askProcedural(live))).toBe('USER_BANNED');
      await room.registerDelegate('delegate_nl', { isConfirmed: false });
      expect(await refusal(nora.askProcedural(live))).toBe(no);

      await room.registerDelegate('delegate_nl');
      expect((await nora.topic(live)).canAskProcedural).toBe(true);
      const question = await nora.askProcedural(live, 'Can we vote now?');
      expect((await marco.see(question)).isProcedural).toBe(true);
      expect((await marco.see(await nora.ask(live))).isProcedural).toBe(false);

      // Like the others from here on: people answer it, and the chair completes it.
      await marco.answer(question, 'After the break');
      await ada.act(question, 'discuss');
      await ada.act(question, 'mark-complete');
      expect(await marco.see(question)).toMatchObject({
        isProcedural: true,
        completedAt: expect.any(String),
        answers: [{ text: 'After the break' }],
      });

      const elsewhere = await ada.call<{ id: string }>('POST', '/events', {
        name: 'Another assembly',
      });
      const other = await ada.openLive({ eventId: elsewhere.id });
      expect(await refusal(nora.askProcedural(other))).toBe(no);
      await ada.askProcedural(other);
      await ada.manage(live, 'close');
      // Always possible, until the topic is in the archive.
      expect(await nora.topic(live)).toMatchObject({ canPost: false, canAskProcedural: true });
      await nora.askProcedural(live);
      expect(await refusal(nora.ask(live))).toBe('TOPIC_CLOSED');
      await ada.manage(live, 'archive');
      expect((await nora.topic(live)).canAskProcedural).toBe(false);
      expect(await refusal(nora.askProcedural(live))).toBe('TOPIC_CLOSED');
    });

    it('is possible 15 times a minute, without holding back others', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      for (let n = 0; n < 15; n += 1) await nora.ask(live, `Question ${n}`);
      expect(await refusal(nora.ask(live, 'One more'))).toBe('TOO_MANY_MESSAGES');
      expect(await refusal(nora.thank(live, 'Thanks', true))).toBe('TOO_MANY_MESSAGES');
      await marco.ask(live, 'Hello');
      room.wait(2);
      await nora.ask(live, 'One more');
    });

    it('INVARIANT: works the same in a live topic and in one with questions and answers', async () => {
      const { ada, nora, marco, sam } = room;
      /** All that happens to a question, told without what is different every time. */
      const story = async (topic: Awaited<ReturnType<Person['topic']>>) => {
        room.emails().length = 0;
        const seen: unknown[] = [];
        const updates = await nora.watching(topic, async () => {
          const first = await nora.ask(topic, 'Budget?');
          const second = await nora.ask(topic, 'The budget?');
          const answer = await marco.answer(first, 'Enough');
          seen.push(await refusal(nora.answer(first)), await refusal(nora.act(first, 'discuss')));
          await marco.edit(answer, { text: 'Plenty' });
          await ada.react(answer);
          await marco.react(first);
          await ada.act(first, 'discuss');
          await sam.markDouble(second, first);
          await ada.act(first, 'mark-complete');
          await nora.thank(topic, 'Thanks', true);
        });
        const { canPost, canReact, canAnswer } = await marco.topic(topic);
        const posts = (await nora.posts(topic)).map((post) => ({
          ...post,
          id: '',
          topicId: '',
          createdAt: '',
          updatedAt: '',
          completedAt: post.completedAt !== null,
          sameAs: post.sameAs?.summary,
          answers: post.answers.map(({ text, numOfReactions, author }) => [
            text,
            numOfReactions,
            author?.name,
          ]),
        }));
        const emails = room.emails().map(({ to, templateKey }) => [to, templateKey]);
        const sheets = Object.keys(await ada.download(topic));
        return {
          posts,
          seen,
          canPost,
          canReact,
          canAnswer,
          emails,
          sheets,
          updates: updates.length,
        };
      };
      const setup = { name: 'Budget', appreciations: true, mustBeSigned: false };
      const live = await story(await ada.createWritten({ ...setup, type: 'LIVE' }));
      expect(live.posts).toHaveLength(3);
      expect(live.emails).toHaveLength(3);
      expect(live).toEqual(await story(await ada.createWritten({ ...setup, type: 'STANDARD' })));
    });
  });

  describe('names', () => {
    it('are always on a question, and on an appreciation when the topic wants that', async () => {
      const { ada, nora } = room;
      const live = await ada.openLive();
      expect(
        await refusal(nora.post(live, { kind: 'QUESTION', summary: 'Hi', anonymous: true })),
      ).toBe('MUST_BE_SIGNED');
      expect(await nora.thank(live, 'Great', true)).toMatchObject({ author: null, isOwn: true });
      await ada.change(live, { mustBeSigned: true });
      expect(await refusal(nora.thank(live, 'Great', true))).toBe('MUST_BE_SIGNED');
      expect((await nora.thank(live, 'Great')).author?.name).toBe('Nora Delegate');
      await ada.change(live, { appreciations: false });
      expect(await refusal(nora.thank(live, 'Great'))).toBe('APPRECIATIONS_DISABLED');
      await nora.ask(live, 'Hi');
    });

    it('INVARIANT: nobody finds out who wrote an anonymous appreciation', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      const seen: unknown[] = [];
      seen.push(
        await marco.watching(live, async () => {
          const message = await nora.thank(live, 'Secret', true);
          await ada.react(message);
          await ada.act(message, 'mark-complete');
        }),
      );
      for (const person of [ada, marco]) seen.push(await person.posts(live));
      seen.push(await ada.download(live));
      const everything = JSON.stringify(seen);
      expect(everything).toContain('Secret');
      expect(everything).not.toMatch(/delegate[_.]nl|Nora|Leiden/);
    });

    it('INVARIANT: nobody finds out who asked a question from when those could be anonymous', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      const question = await nora.ask(live, 'Secret');
      await room.fromBeforeNames(question);
      const seen: unknown[] = [];
      for (const person of [ada, marco]) {
        seen.push(await person.posts(live), await person.overview());
        seen.push(await person.similar(live, 'secret'));
      }
      seen.push(await ada.download(live));
      const everything = JSON.stringify(seen);
      expect(everything).toContain('Secret');
      expect(everything).not.toMatch(/delegate[_.]nl|Nora|Leiden/);
    });

    it('can still be blocked for 30 days after the topic closed, and are then forgotten', async () => {
      const { ada, nora } = room;
      const live = await ada.openLive();
      const [early, late] = [
        await nora.thank(live, 'One', true),
        await nora.thank(live, 'Two', true),
      ];
      const signed = await nora.thank(live, 'Signed');
      await ada.manage(live, 'close');

      room.wait(29 * DAY);
      await room.runJobs();
      let admin = await room.enter('admin');
      await admin.deleteAndBan(early);
      expect(await refusal((await room.enter('delegate_nl')).ask(live))).toBe('USER_BANNED');

      room.wait(2 * DAY);
      await room.runJobs();
      admin = await room.enter('admin');
      expect(await refusal(admin.deleteAndBan(late))).toBe('AUTHOR_UNKNOWN');
      expect((await admin.see(signed)).author?.name).toBe('Nora Delegate');
      await admin.deletePost(late);
    });
  });

  describe('keeping order', () => {
    it('lets people complete and delete their own, and the chair everything, also when answered', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      const [first, second] = [await nora.ask(live, 'First'), await nora.ask(live, 'Second')];
      expect(await refusal(marco.act(first, 'mark-complete'))).toBe('FORBIDDEN');
      expect(await refusal(marco.deletePost(first))).toBe('FORBIDDEN');
      expect((await nora.act(first, 'mark-complete')).completedAt).not.toBeNull();
      expect(await refusal(nora.act(first, 'undo-complete'))).toBe('FORBIDDEN');
      expect((await ada.act(first, 'undo-complete')).completedAt).toBeNull();
      expect((await ada.act(first, 'mark-complete')).completedAt).not.toBeNull();
      await nora.deletePost(second);
      await ada.deletePost(first);
      const answered = await nora.ask(live, 'Third');
      await marco.answer(answered);
      expect(await refusal(nora.deletePost(answered))).toBe('QUESTION_ANSWERED');
      await ada.deletePost(answered);
      expect(await nora.posts(live)).toEqual([]);
    });

    it('deletes a message and blocks its author in one go, but never an administrator', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      const rude = await nora.thank(live, 'Rude', true);
      const written = await nora.ask(await ada.createWritten());
      const fromAda = await ada.ask(live, 'Mine');
      expect(await refusal(marco.deleteAndBan(rude))).toBe('FORBIDDEN');
      expect(await refusal(ada.deleteAndBan(fromAda))).toBe('CANNOT_BAN_ADMIN');
      await ada.deleteAndBan(rude);
      expect((await marco.posts(live)).map(({ id }) => id)).toEqual([fromAda.id]);
      expect(await refusal(nora.ask(live, 'Still here'))).toBe('USER_BANNED');
      expect(await refusal(nora.edit(written, { summary: 'Mine' }))).toBe('USER_BANNED');
      await marco.ask(live, 'Hi');
    });

    it('counts each upvote once, says who gave it, and takes it back', async () => {
      const { ada, nora, marco } = room;
      const live = await ada.openLive();
      const message = await nora.ask(live, 'Hi');
      await Promise.all(Array.from({ length: 5 }, () => marco.react(message)));
      await nora.react(message);
      expect(await marco.see(message)).toMatchObject({ numOfReactions: 2, hasReacted: true });
      expect(await marco.reactors(message)).toEqual(['Marco', 'Nora']);
      await marco.react(message, false);
      expect(await marco.see(message)).toMatchObject({ numOfReactions: 1, hasReacted: false });
      await ada.manage(live, 'close');
      await marco.react(message);
    });
  });

  describe('what the room talks about', () => {
    it('is one question at a time, until it is completed or put away', async () => {
      const { ada, nora } = room;
      const live = await ada.openLive();
      const [first, second] = [await nora.ask(live, 'First'), await nora.ask(live, 'Second')];
      const inFront = async () =>
        (await nora.posts(live)).filter((m) => m.isDiscussed).map((m) => m.summary);
      expect(await refusal(nora.act(first, 'discuss'))).toBe('FORBIDDEN');
      await ada.act(first, 'discuss');
      expect(await inFront()).toEqual(['First']);

      const updates = await nora.watching(live, () => ada.act(second, 'discuss'));
      expect(await inFront()).toEqual(['Second']);
      // The screens also hear about the one that goes away
      expect(updates.map(({ data }) => JSON.parse(data).post.summary).sort()).toEqual([
        'First',
        'Second',
      ]);

      await ada.act(second, 'mark-complete');
      expect(await inFront()).toEqual([]);
      expect(await refusal(ada.act(second, 'discuss'))).toBe('MESSAGE_COMPLETED');
      await ada.act(first, 'discuss');
      await ada.act(first, 'stop-discussing');
      expect(await inFront()).toEqual([]);
      const thanks = await nora.thank(live, 'Thanks');
      expect(await refusal(ada.act(thanks, 'discuss'))).toBe('NOT_A_QUESTION');
    });

    it('ends with its item on the agenda, or else when the topic closes by itself', async () => {
      const { ada, nora } = room;
      const live = await ada.openLive({ willCloseAt: inMinutes(60) });
      const minutesLeft = async () => {
        const { endsAt, now } = await nora.topic(live);
        return endsAt && Math.round((Date.parse(endsAt) - Date.parse(now)) / 60_000);
      };
      const start = await room.startOnAgenda(live, 10);
      expect(await minutesLeft()).toBe(60);
      await start();
      expect(await minutesLeft()).toBe(10);
      room.wait(4);
      expect(await minutesLeft()).toBe(6);
      // The plenary goes on with something else
      await (await room.startOnAgenda(await ada.openLive(), 10))();
      expect(await minutesLeft()).toBe(56);
      expect((await nora.topic(await ada.openLive())).endsAt).toBeNull();
    });
  });

  describe('a double question', () => {
    const setup = async () => {
      const { ada, nora } = room;
      const live = await ada.openLive();
      const first = await nora.ask(live, 'Why pay more?');
      const second = await nora.ask(live, 'Why more?');
      return { live, first, second };
    };

    it('is marked by a scrutineer, points at the first one, and can be opened again', async () => {
      const { nora, sam } = room;
      const { live, first, second } = await setup();
      expect(await refusal(nora.markDouble(second, first))).toBe('FORBIDDEN');
      const updates = await nora.watching(live, () => sam.markDouble(second, first));
      expect(updates).toHaveLength(1);
      expect(updates[0]?.data).toContain('Why pay more?');
      expect(await nora.see(second)).toMatchObject({
        completedAt: expect.any(String),
        sameAs: { id: first.id, summary: 'Why pay more?', topic: { id: live.id } },
      });

      await sam.act(second, 'undo-duplicate');
      expect(await nora.see(second)).toMatchObject({ completedAt: null, sameAs: null });
      expect(await refusal(sam.act(second, 'undo-duplicate'))).toBe('NOT_A_DUPLICATE');
    });

    it('is all that a scrutineer can do with what others wrote', async () => {
      const { sam } = room;
      const { live, first } = await setup();
      expect(
        await refusals([
          sam.act(first, 'mark-complete'),
          sam.act(first, 'undo-complete'),
          sam.act(first, 'discuss'),
          sam.deletePost(first),
          sam.deleteAndBan(first),
          sam.manage(live, 'close'),
        ]),
      ).toEqual(['FORBIDDEN']);
    });

    it('is no longer in front of the room', async () => {
      const { ada, nora, sam } = room;
      const { first, second } = await setup();
      await ada.act(second, 'discuss');
      await sam.markDouble(second, first);
      expect((await nora.see(second)).isDiscussed).toBe(false);
    });

    it('always points at the original, also when that becomes a double itself or is deleted', async () => {
      const { ada, nora, sam } = room;
      const { live, first, second } = await setup();
      const third = await nora.ask(live, 'Why?');
      await sam.markDouble(second, first);
      expect(await refusal(sam.markDouble(third, second))).toBe('NOT_THE_ORIGINAL');
      await sam.markDouble(first, third);
      expect((await nora.see(second)).sameAs?.id).toBe(third.id);
      await ada.deletePost(third);
      expect((await nora.see(second)).sameAs).toBeNull();
    });

    it('cannot be a double of itself or of an appreciation', async () => {
      const { ada, nora, sam } = room;
      const { live, first, second } = await setup();
      const thanks = await nora.thank(live, 'Thanks');
      const why = (id: string) => refusal(sam.markDouble(second, { id }));
      expect(await why(second.id)).toBe('NOT_THE_ORIGINAL');
      expect(await why(thanks.id)).toBe('QUESTION_NOT_FOUND');
      expect(await refusal(sam.markDouble(thanks, first))).toBe('NOT_A_QUESTION');
      await ada.act(second, 'mark-complete');
      expect(await why(first.id)).toBe('MESSAGE_COMPLETED');
    });

    it('can point at a question of another topic, but never shows one from a draft', async () => {
      const { ada, nora, marco, sam } = room;
      const { live, first, second } = await setup();
      const written = await ada.createWritten({ name: 'Budget' });
      const question = await nora.ask(written, 'Why a higher fee?');
      const answer = await marco.answer(question);
      const third = await nora.ask(live, 'Why so much?');
      await sam.markDouble(second, first);
      await sam.markDouble(first, question);
      for (const message of [first, second]) {
        expect((await nora.see(message)).sameAs).toMatchObject({
          id: question.id,
          summary: 'Why a higher fee?',
          topic: { name: 'Budget' },
        });
      }
      for (const id of [answer.id, 'nothing']) {
        expect(await refusal(sam.markDouble(third, { id }))).toBe('QUESTION_NOT_FOUND');
      }
      await ada.change(written, { publishedSince: null });
      expect((await nora.see(first)).sameAs).toBeNull();
      expect(await refusal(sam.markDouble(third, question))).toBe('QUESTION_NOT_FOUND');
    });
  });
});
