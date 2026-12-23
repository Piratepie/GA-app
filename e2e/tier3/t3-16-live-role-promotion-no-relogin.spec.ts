import type { AuthUserDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  expect,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-16: Live Role Promotion & Demotion Without Re-Login (Bug #7)', () => {
    test('T3-16: Same session cookie immediately gains and loses Dashboard & Opportunities Manager rights without re-login @m5 @invariant @bug-fix', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('t316');
      await withConfigBackup(adminClient, async (orig) => {
        const targetClient = await clientAs('restrictedUser');

        expect(
          (
            await targetClient.post('/api/v1/communications', {
              name: 'Deny',
              brief: 'Deny',
              content: '<p>No</p>',
              date: new Date().toISOString(),
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await targetClient.post('/api/v1/opportunities', {
              name: 'Deny',
              content: '<p>No</p>',
              contactEmail: 'e@esn.test',
            })
          ).status,
        ).toBe(403);

        // Promote to Dashboard Manager
        expect(
          (
            await patchConfig(adminClient, {
              dashboardManagers: [...orig.dashboardManagers, PERSONAS.restrictedUser.id],
            })
          ).status,
        ).toBe(200);
        expect(
          (await targetClient.get<AuthUserDto>('/api/v1/auth/me')).body.isDashboardManager,
        ).toBe(true);
        const comm = await targetClient.post<{ id: string }>('/api/v1/communications', {
          name: `LivePromo ${runId}`,
          brief: 'Allowed',
          content: '<p>OK</p>',
          date: new Date().toISOString(),
        });
        expect(comm.status).toBe(201);

        // Promote to Opportunities Manager
        expect(
          (
            await patchConfig(adminClient, {
              opportunitiesManagers: [...orig.opportunitiesManagers, PERSONAS.restrictedUser.id],
            })
          ).status,
        ).toBe(200);
        const opp = await targetClient.post<{ id: string }>('/api/v1/opportunities', {
          name: `LiveOpp ${runId}`,
          content: '<p>OK</p>',
          contactEmail: 'e@esn.test',
        });
        expect(opp.status).toBe(201);

        // Demote from both -> immediate 403
        expect(
          (
            await patchConfig(adminClient, {
              dashboardManagers: orig.dashboardManagers,
              opportunitiesManagers: orig.opportunitiesManagers,
            })
          ).status,
        ).toBe(200);
        expect(
          (
            await targetClient.post('/api/v1/communications', {
              name: 'Demoted',
              brief: 'No',
              content: '<p>No</p>',
              date: new Date().toISOString(),
            })
          ).status,
        ).toBe(403);

        // Removing last admin rejected with 400
        const emptyAdmins = await patchConfig(adminClient, { administrators: [] });
        expect(emptyAdmins.status).toBe(400);
        assertCanonicalError(emptyAdmins);

        await adminClient.delete(`/api/v1/communications/${comm.body.id}`);
        await adminClient.delete(`/api/v1/opportunities/${opp.body.id}`);
      });
    });
  });
