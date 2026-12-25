import {
  type ApiClient,
  type AuthUserDto,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface RoleDto {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  esnRoles: string[];
  members: { id: string }[];
}

async function listRoles(admin: ApiClient): Promise<RoleDto[]> {
  const res = await admin.get<{ roles: RoleDto[] }>('/api/v1/permission-roles');
  expect(res.status).toBe(200);
  return res.body.roles;
}

/** Gives one of the ready-made roles to a person, and takes it back afterwards. */
async function withRole(admin: ApiClient, name: string, userId: string, run: () => Promise<void>) {
  const role = (await listRoles(admin)).find((r) => r.name === name);
  if (!role) throw new Error(`There is no role "${name}"`);
  const save = (members: string[]) =>
    admin.put(`/api/v1/permission-roles/${role.id}`, {
      name: role.name,
      description: role.description,
      permissions: role.permissions,
      esnRoles: role.esnRoles,
      members,
    });
  const before = role.members.map((member) => member.id);
  expect((await save([...before, userId])).status).toBe(200);
  try {
    await run();
  } finally {
    await save(before);
  }
}

const ballots = [{ text: 'Approve the budget?', options: ['Yes', 'No'], majorityType: 'SIMPLE' }];

test.describe('Tier 1 — F34: Permission roles', () => {
  test('T1-F34-01: An administrator makes a role, gives it to a member, and deletes it @ui @wcag @zero-3p', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const guard = attachZeroThirdPartyGuard(page);
    const name = uniqueRunId('Press team');
    await loginViaCasUI(page, PERSONAS.admin.id);
    await page.goto(`${e2eEnv.baseUrl}/configurations?tab=roles`);
    await expect(page.getByRole('heading', { name: 'Audit Commission' })).toBeVisible();
    await assertWcagAA(page, 'Permission roles');

    await page.getByRole('button', { name: 'New role' }).click();
    const dialog = page.getByRole('dialog', { name: 'New role' });
    await dialog.getByLabel('Role name').fill(name);
    const save = dialog.getByRole('button', { name: 'Save role' });
    await expect(save).toBeDisabled();
    await dialog.getByRole('checkbox', { name: 'Manage the dashboard' }).check();
    // A name that was typed but not added with the button must not get lost.
    await dialog
      .getByRole('combobox', { name: 'Members with this role' })
      .fill(PERSONAS.delegateNL.id);
    await assertWcagAA(page, 'New role');
    await save.click();
    await expect(page.getByRole('heading', { name })).toBeVisible();

    const member = await clientAs('delegateNL');
    const me = await member.get<AuthUserDto & { permissions: string[] }>('/api/v1/auth/me');
    expect(me.body.permissions).toContain('dashboard.manage');
    expect(me.body.permissions).not.toContain('topics.manage');

    await page.getByRole('button', { name: `Delete: ${name}` }).click();
    await page
      .getByRole('alertdialog')
      .or(page.getByRole('dialog'))
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(page.getByRole('heading', { name })).toHaveCount(0);
    const after = await member.get<{ permissions: string[] }>('/api/v1/auth/me');
    expect(after.body.permissions).toEqual([]);
    expect((await listRoles(adminClient)).some((role) => role.name === name)).toBe(false);
    guard.assertNoThirdPartyRequests();
  });

  test('T1-F34-02: The Audit Commission sees a whole vote but gets no button to change it @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const session = await createVotingSession(adminClient, {
      name: uniqueRunId('Budget'),
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: null,
    });
    try {
      const saved = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots,
      });
      expect(saved.status).toBe(200);
      await withRole(adminClient, 'Audit Commission', PERSONAS.delegateNL.id, async () => {
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/voting`);
        await expect(page.getByRole('button', { name: 'New session' })).toHaveCount(0);
        await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
        await expect(page.getByRole('heading', { name: session.name })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Publish session' })).toHaveCount(0);
        for (const name of ['Edit details', 'More actions']) {
          await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
        }
        await page.getByRole('tab', { name: 'Ballots' }).click();
        await expect(page.getByText('Approve the budget?')).toBeVisible();
        await expect(page.getByRole('button', { name: /edit|add/i })).toHaveCount(0);
        await page.getByRole('tab', { name: 'Voters' }).click();
        await expect(page.getByText('Add or import seats')).toHaveCount(0);
        await assertWcagAA(page, 'Managing a vote with read access');
      });
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F34-03: A check-in helper of one roll call can tick people there and nowhere else @ui', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const rollCall = { type: 'ROLL_CALL', isWeighted: false, publishedSince: pastIso(60) };
    const mine = await createVotingSession(adminClient, {
      ...rollCall,
      name: uniqueRunId('Plenary'),
    });
    const other = await createVotingSession(adminClient, {
      ...rollCall,
      name: uniqueRunId('Other'),
    });
    try {
      const seats = await adminClient.post(`/api/v1/voting-sessions/${mine.id}/voters`, {
        voters: [
          {
            voterIdentifier: 'ROMA',
            label: 'ESN Roma',
            weight: 1,
            holderUserId: PERSONAS.delegateIT.id,
          },
        ],
      });
      expect(seats.status, seats.rawText).toBeLessThan(300);

      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${mine.id}/manage`);
      await page.getByRole('button', { name: 'Edit details' }).click();
      const ownRules = page.getByRole('switch', { name: 'Use different rules for this session' });
      await ownRules.click();
      await expect(page.getByRole('switch', { name: 'Leave out abstentions' })).toBeVisible();
      await ownRules.click();
      await page.getByRole('button', { name: 'Add helper' }).click();
      await page.getByLabel('ESN username of helper 1').fill(PERSONAS.delegateNL.id);
      await page.getByLabel('Role of helper 1').selectOption({ label: 'Check-in helper' });
      await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      const helper = await clientAs('delegateNL');
      const publish = await helper.post(`/api/v1/voting-sessions/${mine.id}/publish-results`);
      expect(publish.status).toBe(403);
      const elsewhere = await helper.put(`/api/v1/voting-sessions/${other.id}`, { name: 'x' });
      expect(elsewhere.status).toBe(403);

      await page.context().clearCookies();
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${mine.id}/manage`);
      const seat = page.getByRole('checkbox', { name: /ESN Roma/ });
      await seat.click();
      await expect(seat).toBeChecked();
      await expect(page.getByRole('button', { name: 'Edit details' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /publish/i })).toHaveCount(0);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${mine.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${other.id}`);
    }
  });

  test('T1-F34-04: The settings page only shows the parts somebody has a role for @ui', async ({
    adminClient,
    page,
  }) => {
    const name = uniqueRunId('Mail editor');
    const created = await adminClient.post<RoleDto>('/api/v1/permission-roles', {
      name,
      description: '',
      permissions: ['emails.manage'],
      esnRoles: [],
      members: [PERSONAS.delegateNL.id],
    });
    expect(created.status).toBe(201);
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('E-mail Texts');
      await expect(page.getByRole('link', { name: 'All configurations' })).toHaveCount(0);
      await page.goto(`${e2eEnv.baseUrl}/profile`);
      await expect(page.getByText('Edit e-mail texts')).toBeVisible();
    } finally {
      await adminClient.delete(`/api/v1/permission-roles/${created.body.id}`);
    }
    await page.goto(`${e2eEnv.baseUrl}/configurations`);
    await expect(page.getByText('No access to this page')).toBeVisible();
  });

  test('T1-F34-05: The International Board manages topics but cannot see draft votes @ui', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const session = await createVotingSession(adminClient, {
      name: uniqueRunId('Hidden draft'),
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: futureIso(600),
    });
    try {
      await withRole(adminClient, 'International Board', PERSONAS.delegateNL.id, async () => {
        const board = await clientAs('delegateNL');
        const vote = await board.get(`/api/v1/voting-sessions/${session.id}`);
        expect([403, 404]).toContain(vote.status);
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/topics/new`);
        await expect(page.getByText('No access to this page')).toHaveCount(0);
        await expect(page.getByRole('textbox').first()).toBeVisible();
      });
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
