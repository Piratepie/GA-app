import type {
  ApplicationDto,
  OpportunitiesListDto,
  OpportunityDto,
  TopicDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { createTopicContext } from '../setup/topics.js';
import { inMinutes } from '../setup/voting.js';

interface ErrorBody {
  error: { code: string; message: string };
}

describe('Opportunities and applications (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let manager: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    [admin, manager, nl, it_] = await Promise.all([
      apiAs(bundle, 'admin'),
      apiAs(bundle, 'opp_mgr'),
      apiAs(bundle, 'delegate_nl'),
      apiAs(bundle, 'delegate_it'),
    ]);
    (bundle.deps.jobs as InMemoryJobQueue).emailJobs.length = 0;
  });

  const create = (payload: object = {}) =>
    expectOk(
      manager<OpportunityDto>('POST', '/opportunities', {
        name: 'Treasurer',
        publishedSince: inMinutes(-1),
        ...payload,
      }),
    );
  const apply = (client: ApiClient, id: string, body: object = {}) =>
    client<ApplicationDto & ErrorBody>('POST', `/opportunities/${id}/applications`, {
      motivation: 'Numbers are fun',
      ...body,
    });
  const upload = async (client: ApiClient, kind = 'PRIVATE_ATTACHMENT') => {
    const form = new FormData();
    form.append(
      'file',
      new File([Buffer.from('%PDF-1.4\ncv')], 'cv.pdf', { type: 'application/pdf' }),
    );
    form.append('kind', kind);
    return (await expectOk(client<{ id: string }>('POST', '/media/attachments', form))).id;
  };

  it('requires the requested documents, uploaded by the applicant', async () => {
    const { id } = await create({ expectedAttachments: [{ name: 'CV', required: true }] });
    const missing = await apply(nl, id);
    expect(missing.body.error.code).toBe('MISSING_ATTACHMENTS');
    expect(missing.body.error.message).toContain('CV');

    const cv = await upload(it_);
    const attachments = [{ expectedAttachmentName: 'CV', mediaFileId: cv }];
    expect((await apply(nl, id, { attachments })).body.error.code).toBe('INVALID_ATTACHMENT');
    expect((await apply(it_, id, { attachments })).status).toBe(201);
  });

  it('shows the call before people can apply, and opens by the server clock', async () => {
    const willOpenAt = inMinutes(30);
    const { id } = await create({ willOpenAt, willCloseAt: inMinutes(60) });
    const seen = async () => expectOk(nl<OpportunityDto>('GET', `/opportunities/${id}`));
    expect(await seen()).toMatchObject({ isDraft: false, isClosed: true, willOpenAt });
    expect((await apply(nl, id)).body.error.code).toBe('OPPORTUNITY_CLOSED');

    await bundle.prismaHandle.prisma.opportunity.update({
      where: { id },
      data: { willOpenAt: new Date(Date.now() - 1000) },
    });
    expect(await seen()).toMatchObject({ isClosed: false, willOpenAt: null });
    expect((await apply(nl, id)).status).toBe(201);
  });

  it('forgets a planned opening when somebody opens or closes by hand, and refuses to close first', async () => {
    const plan = { willOpenAt: inMinutes(30) };
    const opened = await create(plan);
    await expectOk(manager('POST', `/opportunities/${opened.id}/open`));
    expect((await apply(nl, opened.id)).status).toBe(201);

    const closed = await create(plan);
    const { body } = await manager<OpportunityDto>('POST', `/opportunities/${closed.id}/close`);
    expect(body).toMatchObject({ isClosed: true, willOpenAt: null });

    const { id } = await create(plan);
    const wrong = await manager<ErrorBody>('PUT', `/opportunities/${id}`, {
      willCloseAt: inMinutes(20),
    });
    expect(wrong.body.error.code).toBe('OPENS_AFTER_CLOSING');
  });

  it('keeps applications and files private to the applicant and the managers', async () => {
    const { id } = await create({ additionalManagersIds: ['scrutineer'] });
    const cv = await upload(nl);
    await apply(nl, id, { attachments: [{ expectedAttachmentName: 'CV', mediaFileId: cv }] });
    await apply(it_, id);

    const list = async (client: ApiClient) =>
      (
        await client<{ applications: ApplicationDto[] }>('GET', `/opportunities/${id}/applications`)
      ).body.applications.map((application) => application.applicant.id);
    const helper = await apiAs(bundle, 'scrutineer');
    expect(await list(manager)).toEqual(['delegate_nl', 'delegate_it']);
    expect(await list(helper)).toEqual(['delegate_nl', 'delegate_it']);
    expect(await list(nl)).toEqual(['delegate_nl']);
    expect(await list(await apiAs(bundle, 'restricted_user'))).toEqual([]);

    expect((await helper('GET', `/media/attachments/${cv}`)).status).toBe(200);
    expect((await it_('GET', `/media/attachments/${cv}`)).status).toBe(403);

    const asMember = await nl<OpportunityDto>('GET', `/opportunities/${id}`);
    expect(asMember.body.additionalManagers).toEqual([]);
    expect(asMember.body.numOfApplications).toBeUndefined();
    expect(asMember.body.myApplicationStatus).toBe('PENDING');
  });

  it('lets additional managers edit, but not appoint managers or delete', async () => {
    const { id } = await create({ additionalManagersIds: ['scrutineer'], publishedSince: null });
    const helper = await apiAs(bundle, 'scrutineer');
    expect((await helper('PUT', `/opportunities/${id}`, { name: 'Edited' })).status).toBe(200);
    const attachments = [
      { mediaFileId: await upload(helper, 'PUBLIC_ATTACHMENT'), label: 'Task description' },
    ];
    expect((await helper('PUT', `/opportunities/${id}`, { attachments })).status).toBe(200);
    const same = { additionalManagersIds: ['scrutineer'] };
    expect((await helper('PUT', `/opportunities/${id}`, same)).status).toBe(200);
    const more = { additionalManagersIds: ['scrutineer', 'delegate_nl'] };
    expect((await helper('PUT', `/opportunities/${id}`, more)).status).toBe(403);
    expect((await helper('DELETE', `/opportunities/${id}`)).status).toBe(403);
  });

  it('lists archived opportunities by year', async () => {
    const { id } = await create();
    await manager('POST', `/opportunities/${id}/archive`);
    const year = new Date().getUTCFullYear();
    const active = await nl<OpportunitiesListDto>('GET', '/opportunities');
    expect(active.body).toMatchObject({ total: 0, archivedYears: [year] });
    const archived = await nl<OpportunitiesListDto>(
      'GET',
      `/opportunities?archivedFromYear=${year}`,
    );
    expect(archived.body.total).toBe(1);
  });

  it('goes from rejection to approval to a draft topic with public copies', async () => {
    const { id } = await create();
    const cv = await upload(nl);
    const { body: application } = await apply(nl, id, {
      motivation: 'I <b>count</b>\n\nEvery day',
      attachments: [{ expectedAttachmentName: 'CV', mediaFileId: cv }],
    });
    const path = `/opportunities/${id}/applications/${application.id}`;
    expect((await nl('PUT', path, { motivation: 'Too early' })).status).toBe(403);
    await manager('POST', `${path}/reject`, { reviewMessage: 'More detail' });
    const again = await nl<ApplicationDto>('PUT', path, { motivation: application.motivation });
    expect(again.body).toMatchObject({ status: 'PENDING', rejectedAt: null });
    expect(again.body.attachments).toHaveLength(1);

    const context = await createTopicContext(admin);
    const promote = () =>
      admin<TopicDto & ErrorBody>('POST', '/topics/from-application', {
        applicationId: application.id,
        ...context,
      });
    expect((await promote()).body.error.code).toBe('APPLICATION_NOT_APPROVED');
    await manager('POST', `${path}/approve`, { reviewMessage: 'Welcome' });
    expect(
      (bundle.deps.jobs as InMemoryJobQueue).emailJobs.map((mail) => mail.templateKey),
    ).toEqual(['notify-application-rejected', 'notify-application-approved']);

    const results = await Promise.all([promote(), promote()]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const topic = results.find((result) => result.status === 201)?.body;
    expect(topic).toMatchObject({
      name: 'Treasurer - Nora Delegate',
      isDraft: true,
      content: '<p>I &lt;b&gt;count&lt;/b&gt;</p><p>Every day</p>',
    });
    const copy = topic?.attachments[0];
    expect(copy?.mediaFileId).not.toBe(cv);
    expect((await it_('GET', `/media/attachments/${copy?.mediaFileId}`)).status).toBe(200);
    expect(await bundle.prismaHandle.prisma.topic.count()).toBe(1);
    expect(await bundle.prismaHandle.prisma.mediaFile.count()).toBe(2);
    expect((await manager('POST', `${path}/reject`, {})).status).toBe(409);
  });

  it('makes only the chosen documents of an application public', async () => {
    const { id } = await create();
    const [form, letter] = [await upload(nl), await upload(nl)];
    const { body: application } = await apply(nl, id, {
      attachments: [
        { expectedAttachmentName: 'Application form', mediaFileId: form },
        { expectedAttachmentName: 'Support letter', mediaFileId: letter },
      ],
    });
    await manager('POST', `/opportunities/${id}/applications/${application.id}/approve`, {});
    const context = await createTopicContext(admin);
    const makeTopic = (publicFileIds: string[]) =>
      admin<TopicDto & ErrorBody>('POST', '/topics/from-application', {
        applicationId: application.id,
        ...context,
        publicFileIds,
      });

    const somebodyElses = await makeTopic([await upload(it_)]);
    expect(somebodyElses.body.error.code).toBe('INVALID_ATTACHMENT');

    const { status, body: topic } = await makeTopic([form]);
    expect(status).toBe(201);
    expect(topic.attachments.map((file) => file.label)).toEqual(['Application form']);
    expect((await it_('GET', `/media/attachments/${letter}`)).status).toBe(403);
  });
});
