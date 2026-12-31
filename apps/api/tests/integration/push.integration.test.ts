import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateRequestDetails, type sendNotification } from 'web-push';
import { createLogger } from '../../src/core/logger.js';
import { PushSender } from '../../src/core/push/sender.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createStandardTopic, createTopicContext } from '../setup/topics.js';
import { createVote } from '../setup/voting.js';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/device-1';
const KEYS = {
  p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
  auth: 'tBHItJI5svbpez7KI4CCXg',
};

describe('Notifications on phones', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;
  const post = vi.fn<typeof sendNotification>();

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl, {}, post);
  });

  afterAll(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await bundle.cleanup();
  });

  beforeEach(async () => {
    const { pool } = bundle.prismaHandle;
    await resetDatabase(pool);
    await seedBaseFixtures(pool);
    [admin, nl, it_] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
    post.mockReset();
    post.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
  });

  const add = (client: ApiClient, endpoint = ENDPOINT) =>
    client<{ error: { code: string } }>('PUT', '/notifications/push', { endpoint, keys: KEYS });
  const isOn = async (client: ApiClient, endpoint = ENDPOINT) =>
    (await expectOk(client<{ isOn: boolean }>('POST', '/notifications/push/check', { endpoint })))
      .isOn;
  const sent = () =>
    post.mock.calls.map(([, payload]) => JSON.parse(String(payload)).notification.title as string);
  const openVote = () =>
    createVote(admin, {
      seats: [{ voterIdentifier: 'NL', label: 'NL', holderUserId: 'delegate_nl' }],
    });
  /** A device that is added gets a first notification; this waits for it and forgets it. */
  const addQuietly = async (client: ApiClient, endpoint?: string) => {
    await expectOk(add(client, endpoint));
    await vi.waitFor(() => expect(sent()).toContain('Notifications are on for this device'));
    post.mockClear();
  };

  it('tells a phone that a vote opened, for this person only', async () => {
    await addQuietly(nl);
    await addQuietly(it_, `${ENDPOINT}-it`);
    const vote = await openVote();
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [subscription, payload, options] = post.mock.calls[0] ?? [];
    expect(subscription).toEqual({ endpoint: ENDPOINT, keys: KEYS });
    expect(JSON.parse(String(payload))).toEqual({
      web_push: 8030,
      notification: {
        title: 'Voting opened',
        body: vote.name,
        navigate: `http://localhost:5173/voting/${vote.id}`,
        tag: `voting.opened:${vote.id}`,
      },
    });
    const { publicKey } = await expectOk(nl<{ publicKey: string }>('GET', '/notifications/push'));
    expect(options).toMatchObject({ urgency: 'high', TTL: 3600, vapidDetails: { publicKey } });
    // What the library makes of it cannot be read by the company in between.
    const request = generateRequestDetails(
      { endpoint: ENDPOINT, keys: KEYS },
      String(payload),
      options,
    );
    expect(String(request.body)).not.toContain(vote.name);
  });

  it('sends one notification for a busy topic until it is read', async () => {
    const topic = await createStandardTopic(admin, await createTopicContext(admin));
    await expectOk(nl('PUT', `/notifications/follows/topic/${topic.id}`));
    await addQuietly(nl);
    const ask = () =>
      expectOk(
        it_('POST', `/topics/${topic.id}/posts`, {
          kind: 'QUESTION',
          summary: 'Why?',
          text: 'Why?',
        }),
      );
    await ask();
    await ask();
    await expectOk(nl('POST', '/notifications/read', {}));
    await ask();
    await vi.waitFor(() => expect(sent()).toEqual(['A new question', 'A new question']));
  });

  it('forgets a phone that is gone, but not one that did not answer', async () => {
    await addQuietly(nl);
    post.mockRejectedValueOnce(Object.assign(new Error('Busy'), { statusCode: 503 }));
    await openVote();
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(await isOn(nl)).toBe(true);
    post.mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }));
    await openVote();
    await vi.waitFor(async () => expect(await isOn(nl)).toBe(false));
  });

  it('forgets the device when somebody else signs in on it', async () => {
    await addQuietly(nl);
    // Only somebody who has the device knows its address.
    expect(await isOn(it_)).toBe(false);
    expect(await isOn(nl)).toBe(false);
    await addQuietly(nl);
    await expectOk(it_('POST', '/notifications/push/remove', { endpoint: ENDPOINT }));
    expect(await isOn(nl)).toBe(true);
    await expectOk(nl('POST', '/notifications/push/remove', { endpoint: ENDPOINT }));
    expect(await isOn(nl)).toBe(false);
  });

  it('only accepts the addresses of push services', async () => {
    const { status, body } = await add(nl, 'https://intranet.example.org/hook');
    expect([status, body.error.code]).toEqual([400, 'UNKNOWN_PUSH_SERVICE']);
    expect(post).not.toHaveBeenCalled();
  });

  it('stops for everybody when an administrator switches it off', async () => {
    await addQuietly(nl);
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { hidePush: true },
    });
    expect((await add(nl)).body.error.code).toBe('PUSH_DISABLED');
    const news = { event: 'voting.opened' as const, title: 'Budget', path: '/voting', tag: 'a' };
    const { prisma, env } = bundle.deps;
    await new PushSender(prisma, env, createLogger('silent'), post).send(news, ['delegate_nl']);
    expect(post).not.toHaveBeenCalled();
  });
});
