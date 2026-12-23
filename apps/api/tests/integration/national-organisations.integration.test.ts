import type { NationalOrganisationDto, NationalOrganisationListDto } from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseXlsx } from '../../src/core/spreadsheet.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

const BASE = '/national-organisations';
const BELGIUM = { code: 'BE', name: 'Belgium', sectionCount: 12, hasVotingRight: true };
const HEADER = 'Code,Country,Sections,Right to vote';

describe('National Organisations', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;

  beforeAll(async () => {
    bundle = await createTestAppBundle(process.env.TEST_DATABASE_URL ?? '');
  });
  afterAll(() => bundle.cleanup());
  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    admin = await apiAs(bundle, 'admin');
  });

  const create = (input: object) =>
    expectOk(admin<NationalOrganisationDto>('POST', BASE, { ...BELGIUM, ...input }));
  const list = async () =>
    (await expectOk(admin<NationalOrganisationListDto>('GET', BASE))).organisations;
  const importCsv = (text: string) => {
    const form = new FormData();
    form.append('file', new File([text], 'list.csv'));
    return admin<{ error: { code: string; message: string } }>('POST', `${BASE}/import`, form);
  };

  it('stores codes in capitals and refuses a code or name twice', async () => {
    expect(await create({ code: ' be ' })).toMatchObject(BELGIUM);
    for (const twice of [
      { code: 'BX', name: 'Belgium' },
      { code: 'be', name: 'Other' },
    ]) {
      const { status, body } = await admin('POST', BASE, { ...BELGIUM, ...twice });
      expect(status).toBe(409);
      expect(body).toMatchObject({ error: { code: 'ORGANISATION_EXISTS' } });
    }
  });

  it('refuses numbers of Sections that cannot be right', async () => {
    for (const sectionCount of [-1, 1.5, 501]) {
      expect((await admin('POST', BASE, { ...BELGIUM, sectionCount })).status).toBe(400);
    }
  });

  it('saves the values of several at once, or of none when one is gone', async () => {
    const belgium = await create({});
    const italy = await create({ code: 'IT', name: 'Italy' });
    const saved = await expectOk(
      admin<NationalOrganisationListDto>('PUT', `${BASE}/values`, {
        organisations: [
          { id: belgium.id, sectionCount: 13, hasVotingRight: true },
          { id: italy.id, sectionCount: 50, hasVotingRight: false },
        ],
      }),
    );
    expect(saved.organisations).toMatchObject([
      { name: 'Belgium', sectionCount: 13, hasVotingRight: true },
      { name: 'Italy', sectionCount: 50, hasVotingRight: false },
    ]);

    await expectOk(admin('DELETE', `${BASE}/${italy.id}`));
    const { status } = await admin('PUT', `${BASE}/values`, {
      organisations: [
        { id: belgium.id, sectionCount: 1, hasVotingRight: true },
        { id: italy.id, sectionCount: 1, hasVotingRight: true },
      ],
    });
    expect(status).toBe(404);
    expect(await list()).toMatchObject([{ name: 'Belgium', sectionCount: 13 }]);
  });

  it('imports a file: adds, changes by code, and leaves the others alone', async () => {
    await create({});
    await create({ code: 'IT', name: 'Italy' });
    expect((await importCsv(`${HEADER}\nbe,Belgium,14,no\nNL,Netherlands,17,yes`)).status).toBe(
      200,
    );
    expect(await list()).toMatchObject([
      { code: 'BE', sectionCount: 14, hasVotingRight: false },
      { code: 'IT', sectionCount: 12, hasVotingRight: true },
      { code: 'NL', sectionCount: 17, hasVotingRight: true },
    ]);
  });

  it.each([
    ['a number is missing', `${HEADER}\nNL,Netherlands,17,yes\nBE,Belgium,,yes`, 'Row 3, Sections'],
    ['the right to vote is unclear', `${HEADER}\nBE,Belgium,3,maybe`, 'Row 2, Right to vote'],
    ['a code is there twice', `${HEADER}\nBE,Belgium,3,yes\nBE,Belgie,3,yes`, 'twice'],
    ['a column is missing', 'Code,Country\nBE,Belgium', 'Sections, Right to vote'],
  ])('imports nothing when %s', async (_case, text, message) => {
    const { status, body } = await importCsv(text);
    expect(status).toBe(400);
    expect(body.error.code).toBe('INVALID_FILE');
    expect(body.error.message).toContain(message);
    expect(await list()).toEqual([]);
  });

  it('exports a file that can be imported again', async () => {
    await create({ hasVotingRight: false });
    const res = await bundle.app.request(`/api/v1${BASE}/export`, {
      headers: { Cookie: admin.cookie ?? '' },
    });
    const file = Buffer.from(await res.arrayBuffer());
    expect(await parseXlsx(file)).toEqual([HEADER.split(','), ['BE', 'Belgium', '12', 'no']]);

    await bundle.deps.prisma.nationalOrganisation.deleteMany();
    const form = new FormData();
    form.append('file', new File([new Uint8Array(file)], 'list.xlsx'));
    await expectOk(admin('POST', `${BASE}/import`, form));
    expect(await list()).toMatchObject([{ ...BELGIUM, hasVotingRight: false }]);
  });
});
