import {
  type AuthUserDto,
  assertWcagAA,
  e2eEnv,
  expect,
  getAdminConfig,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

test.describe('Tier 1 — F67: The GA Chairing Team administers the app', () => {
  test('T1-F67-01: A member of the team can open the settings after signing in @ui', async ({
    page,
  }) => {
    await loginViaCasUI(page, PERSONAS.gaSecretary.id);
    await page.goto(`${e2eEnv.baseUrl}/configurations?tab=access`);
    await page.getByRole('tab', { name: 'Exceptions' }).click();
    await expect(
      page.getByRole('switch', { name: 'The GA Chairing Team administers the app' }),
    ).toBeChecked();
    await expect(page.getByText(`Now through the team: ${PERSONAS.gaSecretary.id}`)).toBeVisible();
    await assertWcagAA(page, 'Access exceptions');
  });

  test('T1-F67-02: The International Board gets its own open calls and the calendar, and no other rights @ui', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const board = await clientAs('boardMember');
    const me = (await board.get<AuthUserDto & { permissions: string[] }>('/api/v1/auth/me')).body;
    expect(me.isAdmin).toBe(false);
    expect([...me.permissions].sort()).toEqual([
      'agenda.propose',
      'calendar.manage',
      'opportunities.create',
      'proposals.submit',
    ]);
    expect((await getAdminConfig(adminClient)).administrators).not.toContain(
      PERSONAS.boardMember.id,
    );

    expect((await board.post('/api/v1/voting-sessions', { name: 'No' })).status).toBe(403);

    await loginViaCasUI(page, PERSONAS.boardMember.id);
    for (const path of ['/configurations', '/topics/new']) {
      await page.goto(`${e2eEnv.baseUrl}${path}`);
      await expect(page.getByText('No access to this page')).toBeVisible();
    }
    for (const path of ['/opportunities/new', '/calendar/new']) {
      await page.goto(`${e2eEnv.baseUrl}${path}`);
      await expect(page.getByRole('textbox').first()).toBeVisible();
      await expect(page.getByText('No access to this page')).toHaveCount(0);
    }
  });
});
