import type { AgendaAmendmentListDto, AgendaChangesDto, AgendaDto } from '@ga-app/shared';
import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface AgendaFixtures {
  eventId: string;
  itemId: string;
  /** What was sent out. */
  versionId: string;
  /** Of the administrator, because only its author can withdraw one. */
  amendmentId: string;
}

export const ITEM = { title: 'Opening' };
export const AMENDMENT = { itemId: null, text: 'Add an item about travel' };

/** A published agenda with one item, which is being discussed. */
export async function createAgendaFixtures(
  bundle: TestAppBundle,
  eventId: string,
): Promise<AgendaFixtures> {
  const admin = await apiAs(bundle, 'admin');
  const path = `/agenda/${eventId}`;
  const { items } = await expectOk(admin<AgendaDto>('POST', `${path}/items`, ITEM));
  const itemId = items[0]?.id ?? '';
  await expectOk(admin('POST', `${path}/publications`, { stage: 'PROVISIONAL' }));
  const { publications } = await expectOk(admin<AgendaChangesDto>('GET', `${path}/changes`));
  await expectOk(admin('PUT', `${path}/current`, { itemId }));
  const { amendments } = await expectOk(
    admin<AgendaAmendmentListDto>('POST', `${path}/amendments`, {
      ...AMENDMENT,
      text: 'Another one',
    }),
  );
  return {
    eventId,
    itemId,
    versionId: publications[0]?.id ?? '',
    amendmentId: amendments[0]?.id ?? '',
  };
}
