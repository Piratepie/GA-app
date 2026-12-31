import {
  assertWcagAA,
  createOpportunity,
  createPdfBuffer,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface CallDto {
  expectedAttachments: { name: string; isPublic: boolean }[];
}

interface ApplicationDto {
  id: string;
  attachments: { expectedAttachmentName: string; url: string; isPublic: boolean }[];
}

const pdf = (name: string) => ({
  name: `${name}.pdf`,
  mimeType: 'application/pdf',
  buffer: createPdfBuffer(name),
});

test.describe('Tier 1 — F80: Private documents in an application', () => {
  test('T1-F80-01: Whoever makes a call chooses what is public, the applicant sees it, and the rest stays out of the topic @ui @wcag', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const call = await createOpportunity(adminClient, {
      name: `Treasurer ${uniqueRunId('private')}`,
      publishedSince: new Date().toISOString(),
      expectedAttachments: [{ name: 'Application form', required: true }],
    });
    const url = `${e2eEnv.baseUrl}/opportunities/${call.id}`;
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${url}/edit`);
      await page.getByRole('tab', { name: 'Documents' }).click();
      await expect(page.getByRole('checkbox', { name: 'Public' })).not.toBeChecked();
      await page.getByRole('checkbox', { name: 'Public' }).check();
      await page.getByRole('button', { name: 'Ask for a document' }).click();
      await page.getByLabel('Name of requested document 2').fill('CV consent form');
      await assertWcagAA(page, 'Choosing which documents are public');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.waitForURL(url);
      const saved = await adminClient.get<CallDto>(`/api/v1/opportunities/${call.id}`);
      const choices = saved.body.expectedAttachments.map(({ name, isPublic }) => [name, isPublic]);
      expect(choices).toEqual([
        ['Application form', true],
        ['CV consent form', false],
      ]);

      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(url);
      const handIn = page.getByRole('region', { name: 'What you hand in' });
      const consentItem = handIn.getByRole('listitem').filter({ hasText: 'CV consent form' });
      await expect(consentItem).toContainText('Private');
      await page.getByRole('button', { name: 'Apply', exact: true }).first().click();
      await page.getByLabel('Your motivation').fill('I like numbers');
      await page.getByLabel('Application form · public').setInputFiles(pdf('form'));
      await page.getByLabel('CV consent form · private').setInputFiles(pdf('consent'));
      await assertWcagAA(page, 'Applying with public and private documents');
      await page.getByRole('button', { name: 'Send application' }).click();
      await expect(page.getByRole('heading', { name: 'Your application' })).toBeVisible();

      await loginAs(page, PERSONAS.admin.id);
      await page.goto(url);
      await page.getByRole('tab', { name: 'Applications (1)' }).click();
      await page.getByRole('button', { name: /Nora/, expanded: false }).click();
      await page.getByRole('button', { name: 'Make a Q&A topic' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('checkbox')).toHaveCount(1);
      await expect(dialog.getByRole('checkbox', { name: /Application form/ })).toBeChecked();
      const staysPrivate = dialog.getByRole('region', { name: 'What stays private' });
      await expect(staysPrivate).toContainText('CV consent form');
      await assertWcagAA(page, 'A topic without the private documents');

      const { body } = await adminClient.get<{ applications: ApplicationDto[] }>(
        `/api/v1/opportunities/${call.id}/applications`,
      );
      const consent = body.applications[0]?.attachments.find((file) => !file.isPublic);
      expect(consent?.expectedAttachmentName).toBe('CV consent form');
      const otherMember = await clientAs('delegateIT');
      expect((await otherMember.get(consent?.url ?? '')).status).toBe(403);
    } finally {
      await adminClient.delete(`/api/v1/opportunities/${call.id}`);
    }
  });

  test('T1-F80-02: A document handed in as private stays private when the call changes and the applicant sends it again @ui', async ({
    adminClient,
    page,
  }) => {
    const documents = (isPublic: boolean) => [{ name: 'CV', required: true, isPublic }];
    const call = await createOpportunity(adminClient, {
      name: `Audit ${uniqueRunId('resend')}`,
      publishedSince: new Date().toISOString(),
      expectedAttachments: documents(false),
    });
    const path = `/api/v1/opportunities/${call.id}`;
    const tickPublic = (isPublic: boolean) =>
      adminClient.put(path, { expectedAttachments: documents(isPublic) });
    const application = async () => {
      const { body } = await adminClient.get<{ applications: ApplicationDto[] }>(
        `${path}/applications`,
      );
      return body.applications[0];
    };
    // Coming back to the tab after a while loads the call again
    const comeBackLater = async () => {
      const reloaded = page.waitForResponse((response) => response.url().endsWith(path));
      await page.clock.fastForward('02:00');
      await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
      // The form has taken the place of the list of documents, so look at what the page got.
      const { expectedAttachments }: CallDto = await (await reloaded).json();
      expect(expectedAttachments).toMatchObject([{ name: 'CV', isPublic: true }]);
    };
    try {
      await page.clock.install();
      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${call.id}`);
      await page.getByRole('button', { name: 'Apply', exact: true }).first().click();
      await page.getByLabel('Your motivation').fill('First try');
      await page.getByLabel('CV · private').setInputFiles(pdf('cv'));
      await tickPublic(true);
      await comeBackLater();
      await expect(page.getByLabel('CV · private')).toBeVisible();
      await page.getByRole('button', { name: 'Send application' }).click();
      await expect(page.getByRole('heading', { name: 'Your application' })).toBeVisible();
      const first = await application();
      expect(first?.attachments[0]?.isPublic).toBe(false);

      await adminClient.post(`${path}/applications/${first?.id}/reject`, {});
      await page.reload();
      await page.getByRole('button', { name: 'Improve and send again' }).click();
      await expect(page.getByLabel('CV · private')).toBeVisible();
      await page.getByRole('button', { name: 'Send again' }).click();
      await expect(page.getByText('In review')).toBeVisible();
      expect((await application())?.attachments[0]?.isPublic).toBe(false);
    } finally {
      await adminClient.delete(path);
    }
  });
});
