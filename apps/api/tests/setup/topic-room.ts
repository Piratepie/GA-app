import type {
  AgendaDto,
  CreateTopicPayload,
  DraftDto,
  NotificationListDto,
  PostDto,
  PostPayload,
  QaOverviewDto,
  SimilarQuestionDto,
  TopicDto,
  TopicSummaryDto,
  TopicsListDto,
  UpdateTopicPayload,
  UserBadgeDto,
  UserSummaryDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import ExcelJS from 'exceljs';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import type { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { forgetAnonymousAuthors, sweepTopics } from '../../src/features/topics/jobs.js';
import { type ApiClient, apiAs } from './api-client.js';
import { createTestAppBundle, type TestAppBundle } from './test-app.js';
import { createTopicContext, type TopicContext } from './topics.js';

/**
 * Topics as people use them. The tests of topics say who does what and what others then see; only
 * this file knows the addresses. Nothing here reads the database, so a test only fails when people
 * would notice.
 */

export class Refused extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`Refused with ${status} ${code}`);
  }
}

/** Why the app said no. Fails when it said yes. */
export async function refusal(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    if (error instanceof Refused) return error.code;
    throw error;
  }
  throw new Error('Expected the app to refuse this, but it did not');
}

/** The same for several actions at once: each must be refused. Returns the different reasons. */
export async function refusals(actions: readonly Promise<unknown>[]): Promise<string[]> {
  return [...new Set(await Promise.all(actions.map(refusal)))];
}

type Id = { id: string };
type InTopic = Id & { topicId: string };
type NewTopic = Partial<CreateTopicPayload>;

export class Person {
  constructor(
    private readonly bundle: TestAppBundle,
    readonly api: ApiClient,
    private readonly context: TopicContext,
  ) {}

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const result = await this.api<T & { error?: { code: string } }>(method, path, body);
    if (result.status >= 300) throw new Refused(result.status, result.body?.error?.code ?? '');
    return result.body;
  }

  // --- Topics ----------------------------------------------------------------------------------

  /** Published, open and about Marco, unless `topic` says something else. */
  createWritten(topic: NewTopic = {}): Promise<TopicDto> {
    return this.call('POST', '/topics', {
      type: 'STANDARD',
      name: 'Candidate for treasurer',
      publishedSince: new Date(Date.now() - 1000).toISOString(),
      subjects: [{ type: 'USER', userId: 'delegate_it' }],
      ...this.context,
      ...topic,
    });
  }
  /** Published and prepared, but not open yet. */
  prepareLive(topic: NewTopic = {}): Promise<TopicDto> {
    return this.createWritten({
      type: 'LIVE',
      name: 'Plenary questions',
      opensByHand: true,
      mustBeSigned: false,
      appreciations: true,
      ...topic,
    });
  }
  async openLive(topic: NewTopic = {}): Promise<TopicDto> {
    return this.manage(await this.prepareLive(topic), 'open');
  }
  topic = ({ id }: Id) => this.call<TopicDto>('GET', `/topics/${id}`);
  change = ({ id }: Id, change: UpdateTopicPayload) =>
    this.call<TopicDto>('PUT', `/topics/${id}`, change);
  manage = ({ id }: Id, action: 'open' | 'close' | 'archive' | 'unarchive' | 'duplicate') =>
    this.call<TopicDto>('POST', `/topics/${id}/${action}`);
  deleteTopic = ({ id }: Id) => this.call('DELETE', `/topics/${id}`);
  async topics(query: Record<string, string> = {}): Promise<string[]> {
    const { topics } = await this.call<TopicsListDto>('GET', `/topics?${params(query)}`);
    return topics.map(({ name }) => name);
  }
  relate = (a: Id, b: Id) => this.call('POST', `/topics/${a.id}/related/${b.id}`);
  unrelate = (a: Id, b: Id) => this.call('DELETE', `/topics/${a.id}/related/${b.id}`);
  async related({ id }: Id): Promise<string[]> {
    const { related } = await this.call<{ related: TopicSummaryDto[] }>(
      'GET',
      `/topics/${id}/related`,
    );
    return related.map(({ name }) => name);
  }
  /** The names of the people that somebody can choose to answer in a topic. */
  async findPeople(search: string): Promise<string[]> {
    const { users } = await this.call<{ users: UserSummaryDto[] }>(
      'GET',
      `/users?${params({ search })}`,
    );
    return users.map(({ name }) => name);
  }
  follow = ({ id }: Id) => this.call('PUT', `/notifications/follows/topic/${id}`);
  /** The news about topics that this person got, the last one first. */
  async news(): Promise<string[]> {
    const { notifications } = await this.call<NotificationListDto>('GET', '/notifications');
    return notifications.flatMap(({ event, count }) => Array<string>(count).fill(event));
  }
  async badges(): Promise<string[]> {
    const { badges } = await this.call<{ badges: UserBadgeDto[] }>('GET', '/users/me/badges');
    return badges.map(({ badgeId }) => badgeId);
  }
  stopEmails = () =>
    this.call('PUT', '/users/me/preferences', { emailNotificationsEnabled: false });
  /** A document that can be added to a topic. */
  async upload(label: string): Promise<{ mediaFileId: string; label: string }> {
    const form = new FormData();
    form.append('kind', 'PUBLIC_ATTACHMENT');
    form.append('file', new File(['%PDF-1.4\n%%EOF'], 'file.pdf', { type: 'application/pdf' }));
    const { id } = await this.call<Id>('POST', '/media/attachments', form);
    return { mediaFileId: id, label };
  }
  async canDownload(url: string): Promise<boolean> {
    const headers = { Cookie: this.api.cookie ?? '' };
    return (await this.bundle.app.request(url, { headers })).ok;
  }
  /** The workbook with everything in a topic, as one list of rows per sheet. */
  async download({ id }: Id): Promise<Record<string, unknown[][]>> {
    const response = await this.bundle.app.request(`/api/v1/topics/${id}/export`, {
      headers: { Cookie: this.api.cookie ?? '' },
    });
    if (!response.ok) throw new Refused(response.status, '');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    return Object.fromEntries(
      workbook.worksheets.map((sheet) => [
        sheet.name,
        sheet.getSheetValues().flatMap((row) => (Array.isArray(row) ? [row.slice(1)] : [])),
      ]),
    );
  }

  // --- What people write -----------------------------------------------------------------------

  post = ({ id }: Id, post: PostPayload) => this.call<PostDto>('POST', `/topics/${id}/posts`, post);
  ask = (topic: Id, summary = 'Why you?', text = '') =>
    this.post(topic, { kind: 'QUESTION', summary, text });
  askProcedural = (topic: Id, summary = 'Can we vote now?') =>
    this.post(topic, { kind: 'QUESTION', summary, isProcedural: true });
  answer = ({ topicId, id }: InTopic, text = 'Because') =>
    this.post({ id: topicId }, { kind: 'ANSWER', parentId: id, text });
  thank = (topic: Id, text: string, anonymous = false) =>
    this.post(topic, { kind: 'APPRECIATION', text, anonymous });
  edit = (post: InTopic, change: { summary?: string; text?: string }) =>
    this.call<PostDto>('PUT', postPath(post), change);
  deletePost = (post: InTopic) => this.call('DELETE', postPath(post));
  deleteAndBan = (post: InTopic) => this.call('POST', `${postPath(post)}/delete-and-ban`);
  react = (post: InTopic, isOn = true) =>
    this.call<PostDto>(isOn ? 'POST' : 'DELETE', `${postPath(post)}/reactions`);
  async reactors(post: InTopic): Promise<string[]> {
    return firstNames(await this.call('GET', `${postPath(post)}/reactions`));
  }
  act = (
    post: InTopic,
    action: 'mark-complete' | 'undo-complete' | 'discuss' | 'stop-discussing' | 'undo-duplicate',
  ) => this.call<PostDto>('POST', `${postPath(post)}/${action}`);
  markDouble = (post: InTopic, original: Id) =>
    this.call<PostDto>('POST', `${postPath(post)}/duplicate`, { postId: original.id });
  /** Everything in a topic, newest first. */
  async posts({ id }: Id, search = ''): Promise<PostDto[]> {
    const path = `/topics/${id}/posts?${params({ search })}`;
    return (await this.call<{ posts: PostDto[] }>('GET', path)).posts;
  }
  /** One question or appreciation as this person sees it now. */
  async see({ topicId, id }: InTopic): Promise<PostDto> {
    const post = (await this.posts({ id: topicId })).find((entry) => entry.id === id);
    if (!post) throw new Error('This is not in the topic');
    return post;
  }
  async overview(query: Record<string, string> = {}): Promise<QaOverviewDto['topics']> {
    return (await this.call<QaOverviewDto>('GET', `/topics/overview?${params(query)}`)).topics;
  }
  async similar({ id }: Id, text: string): Promise<SimilarQuestionDto[]> {
    const body = { topicId: id, text };
    return (
      await this.call<{ questions: SimilarQuestionDto[] }>(
        'POST',
        '/topics/similar-questions',
        body,
      )
    ).questions;
  }

  // --- Drafts ----------------------------------------------------------------------------------

  saveDraft = (type: 'QUESTION' | 'ANSWER', { id }: Id, text: string) =>
    this.call<DraftDto>('POST', '/drafts', { type, refId: id, text });
  changeDraft = ({ id }: Id, text: string) => this.call<DraftDto>('PUT', `/drafts/${id}`, { text });
  deleteDraft = ({ id }: Id) => this.call('DELETE', `/drafts/${id}`);
  draft = ({ id }: Id) => this.call<DraftDto>('GET', `/drafts/${id}`);
  async drafts(topic?: Id): Promise<string[]> {
    const query = params(topic ? { topicId: topic.id } : {});
    const { drafts } = await this.call<{ drafts: DraftDto[] }>('GET', `/drafts?${query}`);
    return drafts.map(({ text }) => text).sort();
  }

  /** Has the topic open on a screen while `run` happens, and returns what that screen was sent. */
  async watching({ id }: Id, run: () => Promise<unknown>): Promise<ScreenUpdate[]> {
    const response = await this.bundle.app.request(`/api/v1/sse/topics/${id}`, {
      headers: { Cookie: this.api.cookie ?? '' },
    });
    if (!response.ok || !response.body) throw new Refused(response.status, '');
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let received = '';
    const readUntil = async (isDone: () => boolean) => {
      while (!isDone()) {
        const { done, value } = await reader.read();
        if (done) return;
        received += value;
      }
    };
    await readUntil(() => received.includes('event: connected'));
    await run();
    // An update of our own, after everything that `run` caused
    this.bundle.deps.realtime.publish(`topic:${id}`, 'test.end', {});
    await readUntil(() => received.includes('event: test.end'));
    await reader.cancel();
    return parseUpdates(received).filter(({ event }) => /^(topic|post)\./.test(event));
  }
}

export interface ScreenUpdate {
  event: string;
  data: string;
}

const parseUpdates = (stream: string): ScreenUpdate[] =>
  stream.split('\n\n').flatMap((block) => {
    const event = /^event: (.*)$/m.exec(block)?.[1];
    return event ? [{ event, data: /^data: (.*)$/m.exec(block)?.[1] ?? '' }] : [];
  });

const params = (query: Record<string, string>) => new URLSearchParams(query).toString();
const postPath = ({ topicId, id }: InTopic) => `/topics/${topicId}/posts/${id}`;
const firstNames = ({ users }: { users: UserSummaryDto[] }) =>
  users.map(({ name }) => name.split(' ')[0] ?? '').sort();

/** An empty assembly before each test, with the people that take part in it. */
export function useTopicRoom() {
  const room = {} as {
    bundle: TestAppBundle;
    eventId: string;
    /** Administrator */
    ada: Person;
    /** An ordinary member who asks */
    nora: Person;
    /** The person who answers */
    marco: Person;
    /** Has the role to mark double questions */
    sam: Person;
    /** Is blocked */
    bram: Person;
  };

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    room.bundle = await createTestAppBundle(dbUrl);
  });
  afterAll(() => room.bundle.cleanup());
  afterEach(() => {
    vi.useRealTimers();
  });

  let context: TopicContext;
  const enter = async (userId: string) =>
    new Person(room.bundle, await apiAs(room.bundle, userId), context);

  beforeEach(async () => {
    const { pool } = room.bundle.prismaHandle;
    await resetDatabase(pool);
    await seedBaseFixtures(pool);
    context = await createTopicContext(await apiAs(room.bundle, 'admin'));
    room.eventId = context.eventId;
    [room.ada, room.nora, room.marco, room.sam, room.bram] = await Promise.all([
      enter('admin'),
      enter('delegate_nl'),
      enter('delegate_it'),
      enter('scrutineer'),
      enter('banned_user'),
    ]);
    await room.ada.call('POST', '/permission-roles', {
      name: 'Reviewers',
      permissions: ['topics.review'],
      members: ['scrutineer'],
    });
    emails().length = 0;
  });

  const emails = () => (room.bundle.deps.jobs as InMemoryJobQueue).emailJobs;

  return Object.assign(room, {
    enter,
    emails,
    /** Questions always have a name now. Old ones can be without, and no request makes one. */
    async fromBeforeNames({ id }: Id) {
      const { prisma } = room.bundle.prismaHandle;
      await prisma.post.update({ where: { id }, data: { isAnonymous: true } });
    },
    /** Registers somebody as a delegate at this assembly. Without `isConfirmed` the team still has to look. */
    async registerDelegate(userId: string, { eventId = room.eventId, isConfirmed = true } = {}) {
      const { prisma } = room.bundle.prismaHandle;
      const { id: organisationId } = await prisma.nationalOrganisation.upsert({
        where: { code: 'NL' },
        create: { code: 'NL', name: 'ESN Netherlands' },
        update: {},
      });
      const status = isConfirmed ? 'CONFIRMED' : 'SUBMITTED';
      await prisma.delegation.upsert({
        where: { eventId_organisationId: { eventId, organisationId } },
        create: { eventId, organisationId, status, delegates: { create: { userId } } },
        update: { status },
      });
    },
    /** Moves the clock of the app. The jobs that run by themselves did not run yet. */
    wait(minutes: number) {
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * 60_000 });
    },
    /** What the app does by itself every minute and every night. */
    async runJobs() {
      await sweepTopics(room.bundle.deps);
      await forgetAnonymousAuthors(room.bundle.deps);
    },
    /** The plenary starts an item of the agenda that is about this topic. */
    async startOnAgenda(topic: Id, minutes: number) {
      const { items } = await room.ada.call<AgendaDto>('POST', `/agenda/${room.eventId}/items`, {
        title: 'Questions',
        topicId: topic.id,
        minutes,
      });
      const itemId = items.at(-1)?.id;
      return () => room.ada.call('PUT', `/agenda/${room.eventId}/current`, { itemId });
    },
  });
}
