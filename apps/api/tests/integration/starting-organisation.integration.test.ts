import type { StartingOrganisationDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

type Answer = StartingOrganisationDto & { error: { code: string } };

describe('Starting organisation', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let path: string;
  let eventId: string;

  beforeAll(async () => {
    bundle = await createTestAppBundle(process.env.TEST_DATABASE_URL ?? '');
  });
  afterAll(() => bundle.cleanup());
  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    admin = await apiAs(bundle, 'admin');
    eventId = (await createGaEventRow(bundle.prismaHandle.pool, { name: 'Spring GA' })).id;
    path = `/starting-organisation/${eventId}`;
    await bundle.deps.prisma.nationalOrganisation.createMany({
      data: [
        { code: 'NL', name: 'Netherlands' },
        { code: 'BE', name: 'Belgium' },
        { code: 'IT', name: 'Italy', hasVotingRight: false },
      ],
    });
  });

  const pick = (input: object = {}) => admin<Answer>('POST', path, input);

  it('picks among those with the right to vote and keeps it for the event', async () => {
    const before = await expectOk(admin<Answer>('GET', path));
    expect(before).toMatchObject({ canPick: true, picks: [] });
    const { picks } = await expectOk(pick());
    expect(picks).toHaveLength(1);
    expect(picks[0]?.organisations.map(({ code }) => code)).toEqual(['BE', 'NL']);
    expect(['BE', 'NL']).toContain(picks[0]?.code);

    // The list can change afterwards; the pick of this event does not.
    await bundle.deps.prisma.nationalOrganisation.deleteMany();
    const member = await apiAs(bundle, 'delegate_nl');
    const after = await expectOk(member<Answer>('GET', path));
    expect(after).toMatchObject({ canPick: false, picks });
  });

  it('gives everybody a chance', async () => {
    const seen = new Set<string>();
    let last: string | null = null;
    // Missing one of the two after 40 picks happens once in 500 billion runs.
    for (let i = 0; i < 40; i++) {
      const { picks }: StartingOrganisationDto = await expectOk(
        pick({ replacesPickId: last, reason: 'Test' }),
      );
      last = picks[0]?.id ?? null;
      seen.add(picks[0]?.code ?? '');
    }
    expect([...seen].sort()).toEqual(['BE', 'NL']);
  });

  it('picks once when two people tap at the same time', async () => {
    const answers = await Promise.all(Array.from({ length: 10 }, () => pick()));
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(answers.filter(({ body }) => body.error?.code === 'ALREADY_PICKED')).toHaveLength(9);
    expect((await expectOk(admin<Answer>('GET', path))).picks).toHaveLength(1);
  });

  it('only picks again with a reason, and keeps showing the first pick', async () => {
    const first = (await expectOk(pick())).picks[0];
    expect((await pick({ replacesPickId: first?.id })).status).toBe(400);
    const { picks } = await expectOk(
      pick({ replacesPickId: first?.id, reason: 'Belgium left the room' }),
    );
    expect(picks).toHaveLength(2);
    expect(picks[0]?.reason).toBe('Belgium left the room');
    expect(picks[1]).toEqual(first);
  });

  it('refuses when there is nobody to pick, or the event is over or unknown', async () => {
    await bundle.deps.prisma.nationalOrganisation.updateMany({ data: { hasVotingRight: false } });
    expect((await pick()).body.error.code).toBe('NO_ORGANISATIONS');
    await bundle.deps.prisma.gaEvent.update({
      where: { id: eventId },
      data: { archivedAt: new Date() },
    });
    expect((await pick()).body.error.code).toBe('EVENT_ARCHIVED');
    expect((await admin('POST', '/starting-organisation/unknown', {})).status).toBe(404);
  });
});
