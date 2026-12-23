import {
  createCategory,
  createEvent,
  createTopic,
  expect,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-07: Custom Role Mapping Edit × rolesAbleToInteract on Q&A & Live Wall', () => {
    test('T3-07: Updating roleMapping immediately unlocks Standard Q&A and Live Wall without re-login @m4 @invariant', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('t307');
      await withConfigBackup(adminClient, async (orig) => {
        const cat = await createCategory(adminClient);
        const evt = await createEvent(adminClient);
        const localClient = await clientAs('delegateNL');

        const s1 = await createTopic(adminClient, {
          type: 'STANDARD',
          name: `RoleS ${runId}`,
          content: '<p>Std</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          rolesAbleToInteract: ['NATIONAL_BOARD'],
          subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
        });
        const l1 = await createTopic(adminClient, {
          type: 'LIVE',
          name: `RoleL ${runId}`,
          content: '<p>Live</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          mustBeSigned: false,
          appreciations: true,
          rolesAbleToInteract: ['NATIONAL_BOARD'],
        });
        await adminClient.post(`/api/v1/topics/${l1.id}/open`);

        try {
          expect(
            (
              await localClient.post(`/api/v1/topics/${s1.id}/questions`, {
                summary: 'Blocked',
                text: 'Body',
              })
            ).status,
          ).toBe(403);
          expect(
            (
              await localClient.post(`/api/v1/topics/${l1.id}/messages`, {
                type: 'QUESTION',
                summary: 'Blocked',
                text: 'Body',
                anonymous: true,
              })
            ).status,
          ).toBe(403);

          expect(
            (
              await patchConfig(adminClient, {
                roleMapping: {
                  ...orig.roleMapping,
                  NATIONAL_BOARD: [
                    ...(orig.roleMapping.NATIONAL_BOARD ?? []),
                    'LOCAL.REGULARBOARD*',
                  ],
                },
              })
            ).status,
          ).toBe(200);

          expect(
            (
              await localClient.post(`/api/v1/topics/${s1.id}/questions`, {
                summary: `Allowed ${runId}`,
                text: 'Now permitted',
              })
            ).status,
          ).toBe(201);
          expect(
            (
              await localClient.post(`/api/v1/topics/${l1.id}/messages`, {
                type: 'QUESTION',
                summary: `Allowed Live ${runId}`,
                text: 'Now permitted',
                anonymous: false,
              })
            ).status,
          ).toBe(201);
        } finally {
          await adminClient.delete(`/api/v1/topics/${s1.id}`);
          await adminClient.delete(`/api/v1/topics/${l1.id}`);
          await adminClient.delete(`/api/v1/categories/${cat.id}`);
          await adminClient.delete(`/api/v1/events/${evt.id}`);
        }
      });
    });
  });
