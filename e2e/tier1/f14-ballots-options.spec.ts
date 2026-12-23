import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createVotingSession,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F14: Ballots & Options Management', () => {
  test('T1-F14-01: Scrutineer adds ballots with RELATIVE, SIMPLE, and TWO_THIRDS majority types @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bal1');
    const scrutClient = await clientAs('scrutineer');
    const session = await createVotingSession(adminClient, {
      name: `Ballots ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const saveRes = await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots: [
          {
            text: 'Board election',
            majorityType: 'RELATIVE',
            options: ['Candidate A', 'Candidate B', 'Candidate C'],
          },
          {
            text: 'Budget approval',
            majorityType: 'SIMPLE',
            options: ['Yes', 'No'],
          },
          {
            text: 'Statutes amendment',
            majorityType: 'TWO_THIRDS',
            options: ['Approve Statute', 'Reject Statute'],
          },
        ],
      });
      expect([200, 201]).toContain(saveRes.status);

      const getRes = await scrutClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(getRes.status).toBe(200);
      expect(getRes.body.ballots).toHaveLength(3);
      expect(getRes.body.ballots?.[0]?.majorityType).toBe('RELATIVE');
      expect(getRes.body.ballots?.[1]?.majorityType).toBe('SIMPLE');
      expect(getRes.body.ballots?.[2]?.majorityType).toBe('TWO_THIRDS');
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F14-02: Scrutineer reorders ballots and options preserving exact sortOrder @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bal2');
    const scrutClient = await clientAs('scrutineer');
    const session = await createVotingSession(adminClient, {
      name: `Reorder ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'B1', majorityType: 'SIMPLE', options: ['Opt1', 'Opt2'] },
              { text: 'B2', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
              { text: 'B3', majorityType: 'RELATIVE', options: ['X', 'Y', 'Z'] },
            ],
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'B3', majorityType: 'RELATIVE', options: ['X', 'Y', 'Z'] },
              { text: 'B1', majorityType: 'SIMPLE', options: ['Opt2', 'Opt1'] },
              { text: 'B2', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
            ],
          })
        ).status,
      ).toBe(200);

      const fetched = await scrutClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(fetched.status).toBe(200);
      expect(fetched.body.ballots?.map((b) => b.text)).toEqual(['B3', 'B1', 'B2']);
      expect(fetched.body.ballots?.[1]?.options.map((o) => o.label)).toEqual(['Opt2', 'Opt1']);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F14-03: Scrutineer edits ballot text/options and deletes a ballot before session starts @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('bal3');
    const scrutClient = await clientAs('scrutineer');
    const session = await createVotingSession(adminClient, {
      name: `EditBal ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'Old B1', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
              { text: 'B2 to delete', majorityType: 'SIMPLE', options: ['A', 'B'] },
            ],
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await scrutClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'Updated B1', majorityType: 'RELATIVE', options: ['Yes', 'No', 'Defer'] },
            ],
          })
        ).status,
      ).toBe(200);

      const fetched = await scrutClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(fetched.body.ballots).toHaveLength(1);
      expect(fetched.body.ballots?.[0]?.text).toBe('Updated B1');
      expect(fetched.body.ballots?.[0]?.options).toHaveLength(3);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F14-04: Ballots follow single-choice + Abstain contract without multi-select flags @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('bal4');
    const session = await createVotingSession(adminClient, {
      name: `SingleChoice ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
    });

    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Motion 1', majorityType: 'SIMPLE', options: ['For', 'Against'] }],
          })
        ).status,
      ).toBe(200);

      const fetched = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      const ballot = fetched.body.ballots?.[0] as unknown as Record<string, unknown> | undefined;
      expect(ballot).toBeDefined();
      expect(ballot?.allowMultiple).toBeUndefined();
      expect(ballot?.maxSelections).toBeUndefined();
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });

  test('T1-F14-05: UI Manage Voting Session Ballots tab displays majority explanation popover @m2 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('balui');
    const session = await createVotingSession(adminClient, {
      name: `UI Ballots ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.scrutineer.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);

      await page.getByRole('tab', { name: /ballots/i }).click();
      await page.getByRole('button', { name: /add ballot/i }).click();
      await page.getByLabel(/ballot question|text/i).fill(`Statute Motion ${runId}`);
      await page.getByLabel(/majority/i).selectOption('TWO_THIRDS');

      const helpTrigger = page.getByRole('button', { name: /majority.*help|explain|info/i });
      await helpTrigger.click();
      await expect(page.getByText(/2\/3|two-thirds/i)).toBeVisible();

      await page.getByRole('button', { name: /save/i }).click();
      await page.reload();
      await page.getByRole('tab', { name: /ballots/i }).click();
      await expect(page.getByText(`Statute Motion ${runId}`)).toBeVisible();
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    }
  });
});
