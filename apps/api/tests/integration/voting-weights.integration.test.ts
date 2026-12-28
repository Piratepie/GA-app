import {
  DEFAULT_GA_RULES,
  daysBefore,
  type Fraction,
  type NationalOrganisationDto,
  type VoterRollDto,
  type VotingSessionDto,
  type VotingWeightsDto,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseXlsx } from '../../src/core/spreadsheet.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

const START = dayFromNow(60);
const BASIS = [
  { code: 'BE', name: 'Belgium', sectionCount: 1, hasVotingRight: true },
  { code: 'IT', name: 'Italy', sectionCount: 6, hasVotingRight: true },
  { code: 'NL', name: 'Netherlands', sectionCount: 3, hasVotingRight: true },
  { code: 'XX', name: 'No vote', sectionCount: 9, hasVotingRight: false },
];

describe('Voting weights', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let member: ApiClient;
  let eventId: string;
  let ids: string[];

  beforeAll(async () => {
    bundle = await createTestAppBundle(process.env.TEST_DATABASE_URL ?? '');
  });
  afterAll(() => bundle.cleanup());
  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    admin = await apiAs(bundle, 'admin');
    member = await apiAs(bundle, 'delegate_nl');
    eventId = (
      await expectOk(admin<{ id: string }>('POST', '/events', { name: 'GA', startsOn: START }))
    ).id;
    ids = [];
    for (const row of BASIS) {
      const saved = await expectOk(
        admin<NationalOrganisationDto>('POST', '/national-organisations', row),
      );
      ids.push(saved.id);
    }
  });

  const publish = (
    basis: object[] = BASIS,
    hasOnlineVoting = false,
    equalShare: Fraction = DEFAULT_GA_RULES.equalVoteShare,
  ) =>
    admin<VotingWeightsDto>('PUT', `/voting-weights/${eventId}`, {
      hasOnlineVoting,
      equalShare,
      basis,
    });
  const read = () => expectOk(member<VotingWeightsDto>('GET', `/voting-weights/${eventId}`));
  const createSession = (input: object = {}) =>
    expectOk(
      admin<VotingSessionDto>('POST', '/voting-sessions', {
        name: 'Budget',
        type: 'FORM_SECRET',
        isWeighted: true,
        eventId,
        ...input,
      }),
    );
  const fill = (id: string) =>
    admin<VoterRollDto>('POST', `/voting-sessions/${id}/voters/from-weights`);
  const seatsOf = (roll: VoterRollDto) =>
    Object.fromEntries(roll.tickets.map((seat) => [seat.voterIdentifier, seat.weight]));

  it('publishes exact weights that members can read, with the dates of the Statutes', async () => {
    expect(await read()).toMatchObject({
      published: null,
      dates: {
        reference: daysBefore(START, 30),
        referenceOnline: daysBefore(START, 15),
        publishBy: daysBefore(START, 7),
      },
    });
    await expectOk(publish());
    const { published } = await read();
    expect(published).toMatchObject({ referenceDate: daysBefore(START, 30), totalWeight: 60 });
    expect(published?.rows.map((row) => [row.code, row.weight])).toEqual([
      ['BE', 13],
      ['IT', 28],
      ['NL', 19],
      ['XX', 0],
    ]);
    await expectOk(publish(BASIS, true));
    expect((await read()).published?.referenceDate).toBe(daysBefore(START, 15));
  });

  it('uses the dates that administrators set in the assembly rules', async () => {
    await bundle.deps.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { gaRules: { ...DEFAULT_GA_RULES, weightReferenceDays: 20, weightPublishDays: 5 } },
    });
    expect((await read()).dates).toMatchObject({
      reference: daysBefore(START, 20),
      publishBy: daysBefore(START, 5),
    });
  });

  it('uses the part of the votes that administrators chose, and keeps what was published', async () => {
    await expectOk(publish());
    const before = await read();
    const equal = { numerator: 1, denominator: 1 };
    await expectOk(admin('PATCH', '/configurations', { gaRules: { equalVoteShare: equal } }));
    expect((await read()).published).toEqual(before.published);

    // Somebody who still sees the old rule does not publish something else by accident.
    expect((await publish()).body).toMatchObject({ error: { code: 'WEIGHTS_CHANGED' } });
    await expectOk(publish(BASIS, false, equal));
    const { published } = await read();
    expect(published).toMatchObject({ equalShare: equal, totalWeight: 3 });
    expect(published?.rows.map((row) => row.weight)).toEqual([1, 1, 1, 0]);
  });

  it('refuses a part above the whole, and weights that do not fit in a seat', async () => {
    const setShare = (numerator: number, denominator: number) =>
      admin('PATCH', '/configurations', {
        gaRules: { equalVoteShare: { numerator, denominator } },
      });
    expect((await setShare(3, 2)).status).toBe(400);
    expect((await setShare(0, 0)).status).toBe(400);

    await expectOk(setShare(49, 100));
    const { prisma } = bundle.deps;
    await prisma.nationalOrganisation.createMany({
      data: Array.from({ length: 150 }, (_, index) => ({
        code: `A${String.fromCharCode(65 + (index % 26), 65 + Math.floor(index / 26))}`,
        name: `Country ${index}`,
        sectionCount: 499,
        hasVotingRight: true,
      })),
    });
    const { body } = await publish(await prisma.nationalOrganisation.findMany(), false, {
      numerator: 49,
      denominator: 100,
    });
    expect(body).toMatchObject({ error: { code: 'WEIGHTS_TOO_LARGE' } });
  });

  it('stays as published when the list changes afterwards', async () => {
    await expectOk(publish());
    const before = await read();
    await expectOk(admin('DELETE', `/national-organisations/${ids[1]}`));
    expect((await read()).published).toEqual(before.published);
  });

  it('refuses to publish something else than what was on the screen', async () => {
    const [first, ...others] = BASIS;
    const { status, body } = await publish([{ ...first, sectionCount: 2 }, ...others]);
    expect(status).toBe(409);
    expect(body).toMatchObject({ error: { code: 'WEIGHTS_CHANGED' } });
    expect((await publish(others)).status).toBe(409);
    expect((await read()).published).toBeNull();
  });

  it('cannot publish without a date or without Sections', async () => {
    await expectOk(admin('PUT', `/events/${eventId}`, { name: 'GA', startsOn: null }));
    expect((await publish()).body).toMatchObject({ error: { code: 'ASSEMBLY_DATE_MISSING' } });
    await expectOk(admin('PUT', `/events/${eventId}`, { name: 'GA', startsOn: START }));
    await bundle.deps.prisma.nationalOrganisation.deleteMany();
    expect((await publish([])).body).toMatchObject({ error: { code: 'NO_WEIGHTS' } });
  });

  it('protects an event with published weights until they are withdrawn', async () => {
    await expectOk(publish());
    expect((await admin('DELETE', `/events/${eventId}`)).status).toBe(409);
    await expectOk(admin('DELETE', `/voting-weights/${eventId}`));
    await expectOk(admin('DELETE', `/events/${eventId}`));
  });

  it('exports the document with percentages that were not rounded', async () => {
    await expectOk(publish());
    const res = await bundle.app.request(`/api/v1/voting-weights/${eventId}/export`, {
      headers: { Cookie: member.cookie ?? '' },
    });
    const [, belgium] = await parseXlsx(Buffer.from(await res.arrayBuffer()));
    expect(belgium?.slice(0, 5)).toEqual(['Belgium', 'BE', '1', 'yes', '13']);
    expect(Number(belgium?.[5])).toBeCloseTo(100 / 6 + 5, 10);
  });

  it('fills the voter list, and updates it later without losing holders or other seats', async () => {
    const { id } = await createSession();
    expect((await fill(id)).body).toMatchObject({ error: { code: 'WEIGHTS_NOT_PUBLISHED' } });
    await expectOk(publish());
    await expectOk(
      admin('POST', `/voting-sessions/${id}/voters`, {
        voters: [{ voterIdentifier: 'NL', label: 'NL', weight: 1, holderUserId: 'delegate_nl' }],
      }),
    );
    expect(seatsOf(await expectOk(fill(id)))).toEqual({ BE: 13, IT: 28, NL: 19 });

    await expectOk(
      admin('POST', `/voting-sessions/${id}/voters`, {
        voters: [{ voterIdentifier: 'extra', label: 'Extra', weight: 2 }],
      }),
    );
    const changed = BASIS.map((row) =>
      row.code === 'IT' ? { ...row, hasVotingRight: false } : row,
    );
    await expectOk(admin('PUT', `/national-organisations/${ids[1]}`, changed[1]));
    await expectOk(publish(changed));
    const roll = await expectOk(fill(id));
    // 2 NOs with 1 and 3 of the 4 Sections: 1/4 + 1/8 and 1/4 + 3/8
    expect(seatsOf(roll)).toEqual({ BE: 3, NL: 5, extra: 2 });
    expect(roll.tickets.find((seat) => seat.voterIdentifier === 'NL')).toMatchObject({
      holderUserId: 'delegate_nl',
    });
  });

  it('gives every NO one vote in a session without weights', async () => {
    await expectOk(publish());
    const { id } = await createSession({ isWeighted: false });
    await expectOk(fill(id));
    expect(seatsOf(await expectOk(fill(id)))).toEqual({ BE: 1, IT: 1, NL: 1 });
  });

  it('gives an NO without Sections a seat only in a session without weights', async () => {
    await expectOk(
      admin('PATCH', '/configurations', {
        gaRules: { equalVoteShare: { numerator: 0, denominator: 1 } },
      }),
    );
    const changed = BASIS.map((row) => (row.code === 'IT' ? { ...row, sectionCount: 0 } : row));
    await expectOk(admin('PUT', `/national-organisations/${ids[1]}`, changed[1]));
    await expectOk(publish(changed, false, { numerator: 0, denominator: 1 }));

    const { id: unweighted } = await createSession({ isWeighted: false });
    expect(seatsOf(await expectOk(fill(unweighted)))).toEqual({ BE: 1, IT: 1, NL: 1 });
    // Filling again keeps the seat.
    expect(seatsOf(await expectOk(fill(unweighted)))).toEqual({ BE: 1, IT: 1, NL: 1 });
    const { id: weighted } = await createSession();
    expect(seatsOf(await expectOk(fill(weighted)))).toEqual({ BE: 1, NL: 3 });
  });

  it('needs the event of the session', async () => {
    const { id } = await createSession({ eventId: null });
    expect((await fill(id)).body).toMatchObject({ error: { code: 'SESSION_WITHOUT_EVENT' } });
  });
});
