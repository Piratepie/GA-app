import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import { dayFromNow, publishProposal, submitProposal } from '../../setup/proposals.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface ProposalsFixtures {
  eventId: string;
  publishedId: string;
  waitingId: string;
  waitingUpdatedAt: string;
}

/** Both are from the administrator, because only the submitter can change a text. */
export async function createProposalsFixtures(
  bundle: TestAppBundle,
  eventId: string,
): Promise<ProposalsFixtures> {
  const admin = await apiAs(bundle, 'admin');
  await expectOk(
    admin('PUT', `/events/${eventId}`, { name: 'Matrix Event', startsOn: dayFromNow(90) }),
  );
  const published = await publishProposal(admin, await submitProposal(admin, { eventId }));
  const waiting = await submitProposal(admin, { eventId });
  return {
    eventId,
    publishedId: published.id,
    waitingId: waiting.id,
    waitingUpdatedAt: waiting.updatedAt,
  };
}
