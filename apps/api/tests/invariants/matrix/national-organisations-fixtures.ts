import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface OrganisationsFixtures {
  id: string;
  regionId: string;
  regionUpdatedAt: string;
}

export async function createOrganisationsFixtures(
  bundle: TestAppBundle,
): Promise<OrganisationsFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const values = { code: 'BE', sectionCount: 3, hasVotingRight: true };
  const { id } = await expectOk(
    admin<{ id: string }>('POST', '/national-organisations', { ...values, name: 'Belgium' }),
  );
  const region = await expectOk(
    admin<{ id: string; updatedAt: string }>('POST', '/regions', {
      name: 'North',
      organisationCodes: ['BE'],
      coordinatorIds: [],
      updatedAt: null,
    }),
  );
  return { id, regionId: region.id, regionUpdatedAt: region.updatedAt };
}
