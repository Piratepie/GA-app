import type { AdminConfiguration, LegalDocumentsDto } from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { SetupTasks } from './SetupTasks';

vi.mock('@/lib/AuthContext', () => ({ useAuth: () => ({ isAdmin: true }) }));

const NEW_APP: Partial<AdminConfiguration> = {
  legalEntityName: '',
  supportEmail: '',
  privacyPolicyUrl: '',
  allowedCountries: [],
  allowedSections: [],
  openLoginConfirmed: false,
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

function show(
  config: Partial<AdminConfiguration>,
  documents: Partial<LegalDocumentsDto['documents'][number]>[] = [],
) {
  const saved: Partial<AdminConfiguration>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (String(input).includes('/legal-documents')) return json({ documents });
    if (init?.method !== 'PATCH') return json(config);
    const body = JSON.parse(String(init.body)) as Partial<AdminConfiguration>;
    saved.push(body);
    return json({ ...config, ...body });
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter>
          <p>Dashboard</p>
          <SetupTasks />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { saved };
}

async function openTasks() {
  const name = 'Finish setting up the app';
  await userEvent.click(await screen.findByRole('button', { name }));
  return within(screen.getByRole('dialog', { name }));
}

describe('SetupTasks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks for everything in a new app, and does not count a draft as a privacy policy', async () => {
    show(NEW_APP, [{ isPublished: false }]);
    expect(screen.queryByRole('heading', { name: 'Fill in a contact address' })).toBeNull();
    const tasks = await openTasks();
    expect(tasks.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Fill in the name of your organisation',
      'Fill in a contact address',
      'Add your privacy policy',
      'Choose who may sign in',
    ]);
  });

  it('leaves out what is done', async () => {
    show({ ...NEW_APP, legalEntityName: 'ESN Example', allowedCountries: ['Netherlands'] }, [
      { isPublished: true },
    ]);
    const tasks = await openTasks();
    expect(tasks.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Fill in a contact address',
    ]);
  });

  it('disappears once an administrator confirms that everybody may sign in', async () => {
    const { saved } = show({
      ...NEW_APP,
      legalEntityName: 'ESN Example',
      supportEmail: 'assembly@example.org',
      privacyPolicyUrl: 'https://example.org/privacy',
    });
    const tasks = await openTasks();
    await userEvent.click(tasks.getByRole('button', { name: 'Everybody may sign in' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Finish setting up the app' })).toBeNull();
    expect(saved).toEqual([{ openLoginConfirmed: true }]);
  });
});
