import type { DecisionDto } from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { PAST_DECISION } from '../../setup/decisions.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';
import { createVote } from '../../setup/voting.js';

export interface DecisionsFixtures {
  pastId: string;
  voteId: string;
}

export async function createDecisionsFixtures(bundle: TestAppBundle): Promise<DecisionsFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const past = await expectOk(admin<DecisionDto>('POST', '/decisions', PAST_DECISION));
  const vote = await createVote(admin, {
    type: 'IMMEDIATE',
    seats: [{ voterIdentifier: 'NL', label: 'ESN Netherlands' }],
  });
  await expectOk(
    admin('POST', `/voting-sessions/${vote.id}/immediate-results`, {
      publish: true,
      ballotCounts: [],
    }),
  );
  return { pastId: past.id, voteId: `vote-${vote.ballots[0]?.id}` };
}
