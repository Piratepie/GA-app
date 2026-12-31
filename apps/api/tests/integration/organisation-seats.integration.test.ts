import type { NationalOrganisationDto, SeatListDto, VotingSessionDto } from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

describe('Seats of the National Organisations', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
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
  const fill = (id: string) => admin<SeatListDto>('POST', `/seat-lists/${id}/from-organisations`);
  const seatsOf = (roll: SeatListDto) =>
    Object.fromEntries(roll.seats.map((seat) => [seat.voterIdentifier, seat.weight]));

  const seatsIn = async (id: string) => {
    const vote = await expectOk(admin<VotingSessionDto>('GET', `/voting-sessions/${id}`));
    return Object.fromEntries(vote.tickets.map((seat) => [seat.voterIdentifier, seat.weight]));
  };

  it('fills the voter list, and updates it later without losing holders or other seats', async () => {
    const { id } = await createSession();
    await expectOk(
      admin('POST', `/seat-lists/${id}/seats`, {
        voters: [{ voterIdentifier: 'NL', label: 'NL', weight: 1, holderUserId: 'delegate_nl' }],
      }),
    );
    expect(seatsOf(await expectOk(fill(id)))).toEqual({ BE: 13, IT: 28, NL: 19 });

    await expectOk(
      admin('POST', `/seat-lists/${id}/seats`, {
        voters: [{ voterIdentifier: 'extra', label: 'Extra', weight: 2 }],
      }),
    );
    await expectOk(
      admin('PUT', `/national-organisations/${ids[1]}`, { ...BASIS[1], hasVotingRight: false }),
    );
    const roll = await expectOk(fill(id));
    // 2 NOs with 1 and 3 of the 4 Sections: 1/4 + 1/8 and 1/4 + 3/8
    expect(seatsOf(roll)).toEqual({ BE: 3, NL: 5, extra: 2 });
    expect(roll.seats.find((seat) => seat.voterIdentifier === 'NL')).toMatchObject({
      holderUserId: 'delegate_nl',
    });
  });

  it('gives every NO one vote in a session without weights, from the same list', async () => {
    const { id } = await createSession({ isWeighted: false });
    expect(seatsOf(await expectOk(fill(eventId)))).toEqual({ BE: 13, IT: 28, NL: 19 });
    expect(await seatsIn(id)).toEqual({ BE: 1, IT: 1, NL: 1 });
    expect(await seatsIn((await createSession()).id)).toEqual({ BE: 13, IT: 28, NL: 19 });
  });

  it('needs the event of the session', async () => {
    const { id } = await createSession({ eventId: null });
    expect((await fill(id)).body).toMatchObject({ error: { code: 'SESSION_WITHOUT_EVENT' } });
  });
});
