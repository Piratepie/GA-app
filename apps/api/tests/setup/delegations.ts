import type { DelegationDto, SaveDelegationPayload } from '@ga-app/shared';
import type { ApiClient } from './api-client.js';
import { expectOk } from './expect-ok.js';
import type { TestAppBundle } from './test-app.js';

/** National Organisations with the right to vote, as code to id. */
export async function createOrganisations(
  bundle: TestAppBundle,
  names: Record<string, string>,
): Promise<Record<string, string>> {
  const rows = await Promise.all(
    Object.entries(names).map(([code, name]) =>
      bundle.deps.prisma.nationalOrganisation.create({ data: { code, name, sectionCount: 3 } }),
    ),
  );
  return Object.fromEntries(rows.map((row) => [row.code, row.id]));
}

export async function uploadLetter(client: ApiClient): Promise<string> {
  const form = new FormData();
  form.append(
    'file',
    new File([Buffer.from('%PDF-1.4\nsigned')], 'letter.pdf', { type: 'application/pdf' }),
  );
  form.append('kind', 'PRIVATE_ATTACHMENT');
  return (await expectOk(client<{ id: string }>('POST', '/media/attachments', form))).id;
}

export const votingDelegate = (id: string, ...colleagues: string[]): SaveDelegationPayload => ({
  delegateIds: [id, ...colleagues],
  votingDelegateId: id,
});

/** Whoever holds the proxy says yes, because it does not count before that. */
export const acceptProxy = (holder: ApiClient, { id }: Pick<DelegationDto, 'id'>) =>
  expectOk(
    holder<DelegationDto>('POST', `/delegations/${id}/proxy-answer`, { answer: 'ACCEPTED' }),
  );

export function confirm(
  admin: ApiClient,
  { id, updatedAt }: Pick<DelegationDto, 'id' | 'updatedAt'>,
): Promise<DelegationDto> {
  return expectOk(
    admin<DelegationDto>('POST', `/delegations/${id}/review`, { decision: 'CONFIRM', updatedAt }),
  );
}
