import type { LegalDocumentDto, LegalDocumentsDto } from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

describe('Legal documents (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let member: ApiClient;
  let nobody: ApiClient;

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
    [admin, member, nobody] = await Promise.all([
      apiAs(bundle, 'admin'),
      apiAs(bundle, 'delegate_nl'),
      apiAs(bundle, null),
    ]);
  });

  const create = (payload: object = {}) =>
    expectOk(
      admin<LegalDocumentDto>('POST', '/legal-documents', {
        title: 'Privacy policy',
        content: '<p>Text</p>',
        isPublished: true,
        ...payload,
      }),
    );
  const titles = async (client: ApiClient) =>
    (await client<LegalDocumentsDto>('GET', '/legal-documents')).body.documents.map(
      ({ title }) => title,
    );

  it('shows published documents without signing in, and drafts only to administrators', async () => {
    const published = await create();
    const draft = await create({ title: 'Draft', content: '', isPublished: false });

    for (const client of [nobody, member]) {
      expect(await titles(client)).toEqual(['Privacy policy']);
      expect((await client('GET', `/legal-documents/${published.id}`)).status).toBe(200);
      expect((await client('GET', `/legal-documents/${draft.id}`)).status).toBe(404);
    }
    expect(await titles(admin)).toEqual(['Privacy policy', 'Draft']);
    expect((await admin('GET', `/legal-documents/${draft.id}`)).status).toBe(200);
  });

  it('does not publish a document without a text or an address', async () => {
    for (const content of ['', '<p></p>', '<p>&nbsp; </p>', '<script>alert(1)</script>']) {
      const { status, body } = await admin<{ error: { code: string } }>(
        'POST',
        '/legal-documents',
        { title: 'Empty', content, isPublished: true },
      );
      expect(status, content).toBe(400);
      expect(body.error.code).toBe('LEGAL_DOCUMENT_EMPTY');
    }
    await create({ content: '', url: 'https://example.org/privacy.pdf' });
  });

  it('cleans the text, and keeps either a text or an http(s) address', async () => {
    const { id, content } = await create({
      content: '<p onclick="x()">Hi<script>x()</script></p>',
    });
    expect(content).toBe('<p>Hi</p>');

    const moved = await expectOk(
      admin<LegalDocumentDto>('PUT', `/legal-documents/${id}`, {
        title: 'Privacy policy',
        content: '<p>Old</p>',
        url: 'https://example.org/privacy',
        isPublished: true,
      }),
    );
    expect(moved).toMatchObject({ content: '', url: 'https://example.org/privacy' });

    const unsafe = { title: 'Bad', url: 'javascript:alert(1)', isPublished: true };
    expect((await admin('POST', '/legal-documents', unsafe)).status).toBe(400);
  });

  it('changes the order without changing the date that readers see', async () => {
    const first = await create({ title: 'First' });
    const second = await create({ title: 'Second' });
    await create({ title: 'Third' });

    await expectOk(
      admin('POST', `/legal-documents/${first.id}/swap-sort`, { otherDocumentId: second.id }),
    );
    expect(await titles(nobody)).toEqual(['Second', 'First', 'Third']);
    const after = await admin<LegalDocumentDto>('GET', `/legal-documents/${first.id}`);
    expect(after.body.updatedAt).toBe(first.updatedAt);

    await admin('DELETE', `/legal-documents/${second.id}`);
    expect(await titles(nobody)).toEqual(['First', 'Third']);
  });
});
