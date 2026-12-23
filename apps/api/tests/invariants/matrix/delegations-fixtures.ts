import type { DelegationDto } from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { createOrganisations, votingDelegate } from '../../setup/delegations.js';
import { expectOk } from '../../setup/expect-ok.js';
import { dayFromNow } from '../../setup/proposals.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface DelegationsFixtures {
  eventId: string;
  /** The Netherlands, which most test users are from. It has not registered. */
  organisationId: string;
  registered: DelegationDto;
}

export async function createDelegationsFixtures(
  bundle: TestAppBundle,
  eventId: string,
): Promise<DelegationsFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const ids = await createOrganisations(bundle, { NL: 'Netherlands', IT: 'Italy' });
  await expectOk(
    admin('PUT', `/events/${eventId}`, { name: 'Matrix Event', startsOn: dayFromNow(90) }),
  );
  await bundle.deps.prisma.appConfiguration.update({
    where: { id: 1 },
    data: { gaRules: { delegationDocumentRequired: false } },
  });
  const registered = await expectOk(
    admin<DelegationDto>('PUT', `/delegations/${eventId}/${ids.IT}`, votingDelegate('delegate_it')),
  );
  return { eventId, organisationId: ids.NL ?? '', registered };
}
