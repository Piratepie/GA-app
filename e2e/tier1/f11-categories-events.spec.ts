import type { CategoryDto, GaEventDto } from '../fixtures/index.js';
import {
  ALL_CATEGORY_COLORS,
  createCategory,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F11: Categories & Events CRUD', () => {
  test('T1-F11-01: Admin creates, fetches, updates, and deletes a Category @m1', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('cat');
    const created = await adminClient.post<CategoryDto>('/api/v1/categories', {
      name: `Alpha ${runId}`,
      color: 'ESNcyan',
    });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(`Alpha ${runId}`);
    expect(created.body.color).toBe('ESNcyan');
    expect(created.body.archivedAt).toBeNull();

    const fetched = await adminClient.get<CategoryDto>(`/api/v1/categories/${created.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.id).toBe(created.body.id);

    const updated = await adminClient.put<CategoryDto>(`/api/v1/categories/${created.body.id}`, {
      name: `Beta ${runId}`,
      color: 'ESNpink',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe(`Beta ${runId}`);
    expect(updated.body.color).toBe('ESNpink');

    const deleted = await adminClient.delete(`/api/v1/categories/${created.body.id}`);
    expect(deleted.status).toBe(204);

    const afterDelete = await adminClient.get(`/api/v1/categories/${created.body.id}`);
    expect(afterDelete.status).toBe(404);
  });

  test('T1-F11-02: Category archive, unarchive, ?all=true filtering, and alphabetical sorting @m1', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('catsort');
    const catZ = await createCategory(adminClient, `Z-${runId}`, 'ESNorange');
    const catA = await createCategory(adminClient, `A-${runId}`, 'ESNgreen');
    const delClient = await clientAs('delegateNL');

    try {
      const archRes = await adminClient.post<CategoryDto>(`/api/v1/categories/${catZ.id}/archive`);
      expect(archRes.status).toBe(200);
      expect(archRes.body.archivedAt).not.toBeNull();

      const activeList = await delClient.get<{ categories: CategoryDto[] }>('/api/v1/categories');
      expect(activeList.status).toBe(200);
      expect(activeList.body.categories.some((c) => c.id === catZ.id)).toBe(false);
      expect(activeList.body.categories.some((c) => c.id === catA.id)).toBe(true);

      const allList = await delClient.get<{ categories: CategoryDto[] }>(
        '/api/v1/categories?all=true',
      );
      expect(allList.status).toBe(200);
      const foundZ = allList.body.categories.find((c) => c.id === catZ.id);
      expect(foundZ?.archivedAt).not.toBeNull();

      const unarchRes = await adminClient.post<CategoryDto>(
        `/api/v1/categories/${catZ.id}/unarchive`,
      );
      expect(unarchRes.status).toBe(200);
      expect(unarchRes.body.archivedAt).toBeNull();

      const afterUnarch = await delClient.get<{ categories: CategoryDto[] }>('/api/v1/categories');
      const idxA = afterUnarch.body.categories.findIndex((c) => c.id === catA.id);
      const idxZ = afterUnarch.body.categories.findIndex((c) => c.id === catZ.id);
      expect(idxA).toBeGreaterThanOrEqual(0);
      expect(idxZ).toBeGreaterThan(idxA);
    } finally {
      await adminClient.delete(`/api/v1/categories/${catA.id}`);
      await adminClient.delete(`/api/v1/categories/${catZ.id}`);
    }
  });

  test('T1-F11-03: Admin creates, updates, archives, unarchives, and deletes a GA Event @m1', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('evt');
    const delClient = await clientAs('delegateNL');

    const created = await adminClient.post<GaEventDto>('/api/v1/events', {
      name: `AGM ${runId}`,
    });
    expect(created.status).toBe(201);
    expect(created.body.archivedAt).toBeNull();

    const updated = await adminClient.put<GaEventDto>(`/api/v1/events/${created.body.id}`, {
      name: `AGM Spring ${runId}`,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe(`AGM Spring ${runId}`);

    const archived = await adminClient.post<GaEventDto>(
      `/api/v1/events/${created.body.id}/archive`,
    );
    expect(archived.status).toBe(200);
    expect(archived.body.archivedAt).not.toBeNull();

    const active = await delClient.get<{ events: GaEventDto[] }>('/api/v1/events');
    expect(active.body.events.some((e) => e.id === created.body.id)).toBe(false);

    const all = await delClient.get<{ events: GaEventDto[] }>('/api/v1/events?all=true');
    expect(all.body.events.some((e) => e.id === created.body.id)).toBe(true);

    const unarchived = await adminClient.post<GaEventDto>(
      `/api/v1/events/${created.body.id}/unarchive`,
    );
    expect(unarchived.status).toBe(200);
    expect(unarchived.body.archivedAt).toBeNull();

    const deleted = await adminClient.delete(`/api/v1/events/${created.body.id}`);
    expect(deleted.status).toBe(204);
    expect((await adminClient.get(`/api/v1/events/${created.body.id}`)).status).toBe(404);
  });

  test('T1-F11-04: All 9 ESN and theme category color values are accepted @m1', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('colors');
    const createdIds: string[] = [];
    try {
      for (const color of ALL_CATEGORY_COLORS) {
        const res = await adminClient.post<CategoryDto>('/api/v1/categories', {
          name: `Color-${color}-${runId}`,
          color,
        });
        expect(res.status).toBe(201);
        expect(res.body.color).toBe(color);
        createdIds.push(res.body.id);
      }
    } finally {
      for (const id of createdIds) {
        await adminClient.delete(`/api/v1/categories/${id}`);
      }
    }
  });

  test('T1-F11-05: Admin UI manages Categories & Events under /configurations/categories and /configurations/events @m1 @ui', async ({
    browser,
  }) => {
    const runId = uniqueRunId('uice');
    const catName = `UI Cat ${runId}`;
    const evtName = `UI Event ${runId}`;

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);

      await page.goto(`${e2eEnv.baseUrl}/topics`);
      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('link', { name: 'Topic Categories' }).click();
      await page.getByRole('button', { name: 'New category' }).click();
      const catDialog = page.getByRole('dialog');
      await catDialog.getByLabel('Category name').fill(catName);
      await catDialog.getByRole('radio', { name: 'ESN Green' }).click();
      await catDialog.getByRole('button', { name: 'Create' }).click();
      await expect(page.getByText(catName)).toBeVisible();

      const editCategory = page.getByRole('button', { name: `Edit: ${catName}`, exact: true });
      await editCategory.click();
      await catDialog.getByRole('button', { name: 'Archive', exact: true }).click();
      await expect(page.getByText(catName)).toHaveCount(0);
      await page.getByRole('switch', { name: 'Show archived' }).click();
      await expect(page.getByText(catName)).toBeVisible();

      await editCategory.click();
      await catDialog.getByRole('button', { name: 'Delete', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
      await expect(page.getByText(catName)).toHaveCount(0);

      // Events tab
      await page.goto(`${e2eEnv.baseUrl}/configurations/events`);
      await page.getByRole('button', { name: 'New event' }).click();
      const evtDialog = page.getByRole('dialog');
      await evtDialog.getByLabel('Event name').fill(evtName);
      await evtDialog.getByRole('button', { name: 'Create' }).click();
      await expect(page.getByText(evtName)).toBeVisible();

      await page.getByRole('button', { name: `Edit: ${evtName}`, exact: true }).click();
      await expect(evtDialog.getByLabel('First day of the assembly')).toBeVisible();
      await evtDialog.getByRole('button', { name: 'Delete', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
      await expect(page.getByText(evtName)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
