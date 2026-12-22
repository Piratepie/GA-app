import {
  createPngBuffer,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-17: Custom Badge Creation + Award × Owner-Only firstSeenAt × Profile Celebration', () => {
  test('T3-17: Admin inspect preserves firstSeenAt=null; owner profile view stamps firstSeenAt; revoke removes badge @m5 @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('t317');
    const nlClient = await clientAs('delegateNL');

    expect(
      (
        await adminClient.post('/api/v1/badges', {
          id: 'RISING_STAR',
          name: 'Dup',
          description: 'Invalid',
        })
      ).status,
    ).toBe(400);

    const img = await adminClient.uploadMultipart<{ id: string }>('/api/v1/media/images', {
      file: { name: 'b.png', mimeType: 'image/png', buffer: createPngBuffer(128, 128) },
    });
    expect(img.status).toBe(201);

    const badge = await adminClient.post<{ id: string }>('/api/v1/badges', {
      name: `Badge ${runId}`,
      description: `Custom badge ${runId}`,
      imageMediaId: img.body.id,
    });
    expect(badge.status).toBe(201);

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      expect(
        (await adminClient.post(`/api/v1/users/${PERSONAS.delegateNL.id}/badges/${badge.body.id}`))
          .status,
      ).toBe(201);

      const adminInspect = await adminClient.get<{ firstSeenAt: string | null }>(
        `/api/v1/users/${PERSONAS.delegateNL.id}/badges/${badge.body.id}`,
      );
      expect(adminInspect.status).toBe(200);
      expect(adminInspect.body.firstSeenAt).toBeNull();

      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/profile`);
      await page.getByText(`Badge ${runId}`).first().click();

      const ownerDetail = await nlClient.get<{ firstSeenAt: string | null }>(
        `/api/v1/users/me/badges/${badge.body.id}`,
      );
      expect(ownerDetail.status).toBe(200);
      expect(ownerDetail.body.firstSeenAt).not.toBeNull();

      expect(
        (
          await adminClient.delete(
            `/api/v1/users/${PERSONAS.delegateNL.id}/badges/${badge.body.id}`,
          )
        ).status,
      ).toBe(204);
    } finally {
      await ctx.close();
      await adminClient.delete(`/api/v1/badges/${badge.body.id}`);
    }
  });
});
