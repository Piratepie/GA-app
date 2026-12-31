import { describe, expect, it } from 'vitest';
import { refusal, refusals, useTopicRoom } from '../../setup/topic-room.js';
import { inMinutes } from '../../setup/voting.js';

describe('Topics: questions and answers in writing', () => {
  const room = useTopicRoom();

  describe('a question', () => {
    it('can be changed and deleted by who asked it and by administrators, until it has an answer', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic, 'First');
      expect(await refusal(marco.edit(question, { summary: 'Mine' }))).toBe('FORBIDDEN');
      expect(await refusal(marco.deletePost(question))).toBe('FORBIDDEN');
      expect((await nora.edit(question, { summary: 'Better' })).summary).toBe('Better');
      expect((await ada.edit(question, { summary: 'Best' })).summary).toBe('Best');

      const answer = await marco.answer(question);
      for (const person of [nora, ada]) {
        expect(await refusal(person.edit(question, { summary: 'Late' }))).toBe('QUESTION_ANSWERED');
      }
      expect(await refusal(nora.deletePost(question))).toBe('QUESTION_ANSWERED');
      await ada.deletePost(answer);
      await nora.deletePost(question);
      expect(await nora.posts(topic)).toEqual([]);
    });

    it('cannot be changed any more once the topic is closed, only taken back', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic);
      await ada.manage(topic, 'close');
      expect(await refusal(nora.edit(question, { summary: 'Late' }))).toBe('TOPIC_CLOSED');
      await nora.deletePost(question);
    });

    it('needs a summary of at most 100 characters, and keeps the text as it was typed', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten();
      expect(await refusal(nora.ask(topic, '  '))).toBe('VALIDATION_ERROR');
      expect(await refusal(nora.ask(topic, 'x'.repeat(101)))).toBe('VALIDATION_ERROR');
      expect(await refusal(ada.answer(await nora.ask(topic), ' '))).toBe('VALIDATION_ERROR');
      await nora.ask(topic, 'x'.repeat(100));
      const typed = '<b>1 < 2</b> & "why"?';
      expect(await nora.ask(topic, 'Maths', typed)).toMatchObject({
        text: typed,
        author: { name: 'Nora Delegate' },
        isOwn: true,
      });
    });
  });

  describe('an answer', () => {
    it('comes from the people the topic is about, or from an administrator', async () => {
      const { ada, nora, marco, sam } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic);
      const answer = await marco.answer(question, 'Yes');
      await ada.answer(question, 'Also');
      for (const person of [nora, sam]) {
        expect((await person.topic(topic)).canAnswer).toBe(false);
        expect(await refusal(person.answer(question))).toBe('CANNOT_ANSWER');
        expect(await refusal(person.edit(answer, { text: 'No' }))).toBe('CANNOT_ANSWER');
        expect(await refusal(person.deletePost(answer))).toBe('CANNOT_ANSWER');
      }
      expect((await marco.edit(answer, { text: 'Surely' })).text).toBe('Surely');
      expect((await nora.see(question)).answers.map(({ text }) => text)).toEqual([
        'Surely',
        'Also',
      ]);
    });

    it('can only be changed by its author among the people the topic is about', async () => {
      const { ada, nora, marco, sam } = room;
      const topic = await ada.createWritten({
        subjects: [
          { type: 'USER', userId: 'delegate_it' },
          { type: 'USER', userId: 'scrutineer' },
        ],
      });
      const answer = await marco.answer(await nora.ask(topic));
      expect(await refusal(sam.edit(answer, { text: 'No' }))).toBe('FORBIDDEN');
      expect(await refusal(sam.deletePost(answer))).toBe('FORBIDDEN');
    });

    it('is still possible after the questions close, until the last day for answers', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten({
        willCloseAt: inMinutes(10),
        acceptAnswersUntil: inMinutes(20),
      });
      const question = await nora.ask(topic);
      room.wait(15);
      expect(await refusal(nora.ask(topic))).toBe('TOPIC_CLOSED');
      expect(await marco.topic(topic)).toMatchObject({ canPost: false, canAnswer: true });
      const answer = await marco.answer(question, 'In time');
      room.wait(10);
      expect((await marco.topic(topic)).canAnswer).toBe(false);
      expect(await refusal(marco.answer(question))).toBe('CANNOT_ANSWER');
      expect(await refusal(marco.edit(answer, { text: 'Late' }))).toBe('CANNOT_ANSWER');
      // Moderating goes on
      await ada.deletePost(answer);
    });

    it('belongs to a question, not to an appreciation or to another topic', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten({ appreciations: true });
      const question = await nora.ask(topic);
      const answer = await marco.answer(question);
      for (const post of [answer, await nora.thank(topic, 'Thanks')]) {
        expect(await refusal(marco.answer(post))).toBe('NOT_A_QUESTION');
      }
      const other = await ada.createWritten();
      const misplaced = { ...question, topicId: other.id };
      expect(await refusal(marco.answer(misplaced))).toBe('POST_NOT_FOUND');
      expect(await refusal(nora.react(misplaced))).toBe('POST_NOT_FOUND');
    });
  });

  describe('upvotes and claps', () => {
    it('count each person once, also for the own question, and can be taken back', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic);
      const answer = await marco.answer(question);
      await Promise.all(Array.from({ length: 5 }, () => marco.react(question)));
      await nora.react(question);
      await Promise.all(Array.from({ length: 5 }, () => nora.react(answer)));
      await ada.react(answer);

      expect(await nora.see(question)).toMatchObject({
        numOfReactions: 2,
        hasReacted: true,
        answers: [{ numOfReactions: 2, hasReacted: true }],
      });
      expect(await nora.reactors(question)).toEqual(['Marco', 'Nora']);
      expect(await nora.reactors(answer)).toEqual(['Ada', 'Nora']);

      await nora.react(question, false);
      await nora.react(answer, false);
      expect(await nora.see(question)).toMatchObject({
        numOfReactions: 1,
        hasReacted: false,
        answers: [{ numOfReactions: 1, hasReacted: false }],
      });
    });

    it('stay possible after the topic closed', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic);
      await ada.manage(topic, 'close');
      expect(await nora.topic(topic)).toMatchObject({ canPost: false, canReact: true });
      await nora.react(question);
      expect((await nora.see(question)).numOfReactions).toBe(1);
    });
  });

  describe('the list of questions', () => {
    it('has the newest first, and searches in questions only', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten({ appreciations: true });
      const first = await nora.ask(topic, 'Travel costs');
      room.wait(1);
      await nora.ask(topic, 'Membership fee', 'Who travels?');
      room.wait(2);
      await nora.ask(topic, 'Housing');
      await marco.answer(first, 'Housing is expensive');
      const list = async (search?: string) =>
        (await nora.posts(topic, search)).map(({ summary }) => summary);
      expect(await list()).toEqual(['Housing', 'Membership fee', 'Travel costs']);
      expect(await list('travelling')).toEqual(['Membership fee', 'Travel costs']);
      expect(await list('housing')).toEqual(['Housing']);
    });

    it('goes into the workbook of an administrator, with upvotes, answers and claps', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic, 'Budget?', 'How much?');
      await marco.react(question);
      await nora.react(await marco.answer(question, 'A lot'));
      const { Questions, Answers } = await ada.download(topic);
      expect(Questions?.[1]?.slice(0, 7)).toEqual([
        expect.any(Date),
        expect.stringContaining('Nora Delegate'),
        '',
        'Budget?',
        'How much?',
        1,
        1,
      ]);
      expect(Answers?.[1]).toEqual([
        expect.any(Date),
        'Budget?',
        expect.stringContaining('Marco Delegate'),
        'A lot',
        1,
      ]);
      await expect(nora.download(topic)).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('messages about it', () => {
    it('go to the people the topic is about, and the answer to who asked', async () => {
      const { ada, nora, marco, emails } = room;
      const topic = await ada.createWritten({
        subjects: [
          { type: 'USER', userId: 'delegate_it' },
          { type: 'USER', userId: 'delegate_nl' },
          { type: 'SECTION', name: 'ESN Leiden', email: 'board@leiden.example' },
          { type: 'SECTION', name: 'Without an address' },
        ],
      });
      const question = await nora.ask(topic, 'Budget?');
      expect(emails().map(({ to }) => to)).toEqual(['delegate.it@esn.it', 'board@leiden.example']);
      expect(emails()[0]?.variables).toMatchObject({ detail: 'Budget?', title: topic.name });
      expect(emails()[0]?.variables.url).toContain(question.id);

      emails().length = 0;
      const answer = await marco.answer(question);
      expect(emails().map(({ to }) => to)).toEqual(['delegate.nl@esn.nl']);
      expect(emails()[0]?.variables.url).toContain(answer.id);

      emails().length = 0;
      await nora.answer(question, 'My own question');
      expect(emails()).toEqual([]);
    });

    it('do not go to people who switched them off', async () => {
      const { ada, nora, marco, emails } = room;
      const topic = await ada.createWritten();
      await Promise.all([nora.stopEmails(), marco.stopEmails()]);
      await marco.answer(await nora.ask(topic));
      expect(emails()).toEqual([]);
    });

    it('reach open screens and followers, but not who did it', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten();
      await nora.follow(topic);
      await marco.follow(topic);
      let questionId = '';
      const updates = await marco.watching(topic, async () => {
        const question = await nora.ask(topic);
        questionId = question.id;
        await marco.answer(question);
      });
      expect(updates.map(({ event }) => event)).toEqual(['post.saved', 'post.saved']);
      expect(updates.every(({ data }) => data.includes(questionId))).toBe(true);
      expect(await marco.news()).toEqual(['topic.question']);
      expect(await nora.news()).toEqual(['topic.answer']);
    });
  });

  describe('a draft', () => {
    it('is only for who wrote it, on every device, for a year after the last change', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten();
      const question = await nora.ask(topic);
      const draft = await nora.saveDraft('QUESTION', topic, 'Half a que');
      await marco.saveDraft('ANSWER', question, 'Half an ans');
      expect(
        await refusals([
          marco.draft(draft),
          marco.changeDraft(draft, 'Mine'),
          marco.deleteDraft(draft),
          ada.draft(draft),
        ]),
      ).toEqual(['DRAFT_NOT_FOUND']);
      expect(await (await room.enter('delegate_nl')).drafts(topic)).toEqual(['Half a que']);
      expect(await marco.drafts(topic)).toEqual(['Half an ans']);
      expect(await marco.drafts(await ada.createWritten())).toEqual([]);

      room.wait(200 * 24 * 60);
      const later = await room.enter('delegate_nl');
      await later.changeDraft(draft, 'Half a question');
      room.wait(200 * 24 * 60);
      expect(await (await room.enter('delegate_nl')).drafts()).toEqual(['Half a question']);
      expect(await (await room.enter('delegate_it')).drafts()).toEqual([]);
    });
  });

  it('a draft of an answer goes away with its question', async () => {
    const { ada, nora, marco } = room;
    const question = await nora.ask(await ada.createWritten());
    await marco.saveDraft('ANSWER', question, 'Half an ans');
    await nora.deletePost(question);
    expect(await marco.drafts()).toEqual([]);

    const rude = await nora.ask(await ada.createWritten());
    await marco.saveDraft('ANSWER', rude, 'Half an ans');
    await ada.deleteAndBan(rude);
    expect(await marco.drafts()).toEqual([]);
  });

  describe('the overview', () => {
    it('has all questions with their answers on one page, by category and name, oldest first', async () => {
      const { ada, nora, marco } = room;
      const treasurer = await ada.createWritten({ name: 'Treasurer' });
      const budget = await ada.createWritten({ name: 'Budget' });
      await ada.createWritten({ name: 'Nobody asked' });
      await marco.answer(await nora.ask(treasurer, 'First'), 'Because');
      await nora.ask(treasurer, 'Second');
      await marco.react(await nora.ask(budget, 'How much?'));
      const pages = (await nora.overview()).map(({ name, questions }) => [
        name,
        questions.map((q) => [q.summary, q.numOfUpvotes, q.answers.map(({ text }) => text)]),
      ]);
      expect(pages).toEqual([
        ['Budget', [['How much?', 1, []]]],
        [
          'Treasurer',
          [
            ['First', 0, ['Because']],
            ['Second', 0, []],
          ],
        ],
      ]);
    });

    it('leaves out drafts, for administrators too, and keeps the archive apart', async () => {
      const { ada, nora } = room;
      const [shown, draft, old] = [
        await ada.createWritten({ name: 'Shown' }),
        await ada.createWritten({ name: 'Draft' }),
        await ada.createWritten({ name: 'Old' }),
      ];
      for (const topic of [shown, draft, old]) await nora.ask(topic);
      await ada.change(draft, { publishedSince: null });
      await ada.manage(old, 'archive');
      for (const person of [nora, ada]) {
        const names = async (query?: Record<string, string>) =>
          (await person.overview(query)).map(({ name }) => name);
        expect(await names()).toEqual(['Shown']);
        expect(await names({ archived: 'true' })).toEqual(['Old']);
        expect(await names({ eventId: room.eventId })).toEqual(['Shown']);
        expect(await names({ eventId: 'other' })).toEqual([]);
      }
    });
  });

  describe('questions that look like the one somebody writes', () => {
    it('are found in other words, in every topic', async () => {
      const { ada, nora, marco } = room;
      const topic = await ada.createWritten({ name: 'Budget' });
      const live = await ada.openLive();
      const asked = await nora.ask(topic, 'Why are the membership fees increasing?');
      await nora.ask(topic, 'Who organises the next event?');
      await marco.answer(asked, `Costs went up. ${'x'.repeat(300)}`);
      for (const from of [topic, live]) {
        const found = await marco.similar(from, "What's the membership fee increase?");
        expect(found).toMatchObject([
          { id: asked.id, topic: { name: 'Budget' }, answer: expect.stringMatching(/^Costs.*…$/) },
        ]);
      }
    });

    it('need more than one word in common, and common words do not count', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten();
      await nora.ask(topic, 'What is your plan for the budget?');
      const count = async (text: string) => (await nora.similar(topic, text)).length;
      expect(await count('What is your')).toBe(0);
      expect(await count('Budget for travelling to sections')).toBe(0);
      expect(await count("?!':&|()\\")).toBe(0);
      // One of two words, and two of five
      expect(await count('budget travelling')).toBe(0);
      expect(await count('budget plan travelling housing catering')).toBe(0);
      expect(await count('budget')).toBe(1);
      expect(await count("budget & plan | 'or' <->")).toBe(1);
    });

    it('come with answered ones first, then those of the same topic', async () => {
      const { ada, nora, marco } = room;
      const [own, other, third] = [
        await ada.createWritten({ name: 'Own' }),
        await ada.createWritten({ name: 'Other' }),
        await ada.createWritten({ name: 'Third' }),
      ];
      await marco.answer(await nora.ask(other, 'Travel budget'), 'Yes');
      await nora.ask(own, 'Travel budget');
      await nora.ask(third, 'Travel budget');
      const found = await nora.similar(own, 'travel budget');
      expect(found.map(({ topic, answer }) => [topic.name, answer])).toEqual([
        ['Other', 'Yes'],
        ['Own', null],
        ['Third', null],
      ]);
    });

    it('are at most five, and can be looked up 60 times a minute', async () => {
      const { ada, nora, marco, sam } = room;
      const topic = await ada.createWritten();
      for (let n = 0; n < 6; n += 1) await nora.ask(topic, 'Travel budget');
      expect(await sam.similar(topic, 'travel budget')).toHaveLength(5);
      for (let n = 1; n < 60; n += 1) await sam.similar(topic, 'travel');
      expect(await refusal(sam.similar(topic, 'travel'))).toBe('TOO_MANY_LOOKUPS');
      await marco.similar(topic, 'travel');
    });

    it('never come from a draft, but do from the archive', async () => {
      const { ada, nora } = room;
      const topic = await ada.createWritten();
      const draft = await ada.createWritten();
      const old = await ada.createWritten({ name: 'Old' });
      await nora.ask(draft, 'Secret budget');
      await ada.change(draft, { publishedSince: null });
      await nora.ask(old, 'Secret budget');
      await ada.manage(old, 'archive');
      for (const person of [nora, ada]) {
        const found = await person.similar(topic, 'secret budget');
        expect(found.map((question) => question.topic.name)).toEqual(['Old']);
      }
      expect(await refusal(nora.similar(draft, 'secret budget'))).toBe('TOPIC_NOT_FOUND');
    });
  });
});
