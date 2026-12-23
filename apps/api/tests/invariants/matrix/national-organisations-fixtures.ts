import type { TestAppBundle } from '../../setup/test-app.js';

export interface OrganisationsFixtures {
  id: string;
}

export function createOrganisationsFixtures(bundle: TestAppBundle): Promise<OrganisationsFixtures> {
  return bundle.deps.prisma.nationalOrganisation.create({
    data: { code: 'BE', name: 'Belgium', sectionCount: 3 },
  });
}
