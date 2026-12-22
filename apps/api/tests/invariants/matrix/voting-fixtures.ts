import { apiAs } from '../../setup/api-client.js';
import type { TestAppBundle } from '../../setup/test-app.js';
import { createVote, seatOf } from '../../setup/voting.js';

type SessionRef = Awaited<ReturnType<typeof createVote>>;

export interface VotingFixtures {
  /** Published, with ballots and seats, not started. */
  ready: SessionRef;
  /** A second session, whose voter roll does not overlap with `ready`. */
  other: SessionRef;
  /** Open; `delegate_nl` holds seat NL and seat GUEST has a one-time code. */
  open: SessionRef;
  guestCode: string;
  ended: SessionRef;
  published: SessionRef;
  immediate: SessionRef;
  rollCall: SessionRef;
  qrToken: string;
}

const SEATS = [
  { voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: 'delegate_nl' },
  { voterIdentifier: 'GUEST', label: 'Guest', isGuest: true, holderEmail: 'guest@example.org' },
];

export async function createVotingFixtures(bundle: TestAppBundle): Promise<VotingFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const [ready, other, open, ended, published, immediate, rollCall] = await Promise.all([
    createVote(admin, { seats: SEATS, start: false }),
    createVote(admin, { seats: [{ voterIdentifier: 'FR', label: 'ESN France' }], start: false }),
    createVote(admin, { seats: SEATS }),
    createVote(admin, { seats: SEATS }),
    createVote(admin, { seats: SEATS }),
    createVote(admin, { type: 'IMMEDIATE', seats: SEATS, start: false }),
    createVote(admin, { type: 'ROLL_CALL', seats: SEATS, start: false }),
  ]);
  for (const { id } of [ended, published]) {
    await admin('POST', `/voting-sessions/${id}/stop`);
  }
  await admin('POST', `/voting-sessions/${published.id}/publish-results`);
  const guest = await admin<{ code: string }>(
    'POST',
    `/voting-sessions/${open.id}/tickets/${seatOf(open, 'GUEST')}/guest-code`,
    {},
  );
  const qr = await admin<{ token: string }>(
    'GET',
    `/voting-sessions/${rollCall.id}/roll-call/qr-token`,
  );
  return {
    ready,
    other,
    open,
    ended,
    published,
    immediate,
    rollCall,
    guestCode: guest.body.code,
    qrToken: qr.body.token,
  };
}
