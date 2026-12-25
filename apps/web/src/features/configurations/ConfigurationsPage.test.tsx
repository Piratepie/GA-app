import {
  type AdminConfiguration,
  DEFAULT_GA_RULES,
  DEFAULT_VOTING_RULES,
  type Permission,
} from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ConfigurationsPage } from './ConfigurationsPage';
import { SECTION_GROUPS } from './sections';

let permissions: 'administrator' | Permission[] = 'administrator';
vi.mock('@/lib/AuthContext', () => ({
  useAuth: () => ({
    isAdmin: permissions === 'administrator',
    can: (permission: Permission) =>
      permissions === 'administrator' || permissions.includes(permission),
  }),
}));
vi.mock('@/lib/PublicConfigContext', () => ({
  usePublicConfig: () => ({ config: { hideBadges: false } }),
}));

const CONFIG: Partial<AdminConfiguration> = {
  hideVoting: false,
  hideProposals: true,
  gaRules: DEFAULT_GA_RULES,
  votingRules: DEFAULT_VOTING_RULES,
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

function open(path: string, as: typeof permissions = 'administrator') {
  permissions = as;
  const saved: Partial<AdminConfiguration>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as Partial<AdminConfiguration>;
      saved.push(body);
      return json({ ...CONFIG, ...body });
    }
    if (String(input).includes('/configurations/email-templates')) return json({ templates: [] });
    return json({ ...CONFIG, categories: [], events: [] });
  });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/configurations" element={<ConfigurationsPage />} />
            <Route path="/configurations/:section" element={<ConfigurationsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  /** What another administrator saves arrives while this page is open. */
  const changeElsewhere = (config: Partial<AdminConfiguration>) =>
    act(async () => {
      queryClient.setQueryData(['configurations', 'admin'], { ...CONFIG, ...config });
    });
  return { saved, changeElsewhere };
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('ConfigurationsPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows an administrator every section on one page, and opens the one they choose', async () => {
    open('/configurations');
    expect(title()).toBe('Configurations');
    const all = SECTION_GROUPS.flatMap((group) => group.sections.map(({ key }) => key));
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
      all.map((key) => `/configurations?tab=${key}`),
    );
    await userEvent.click(screen.getByRole('link', { name: 'Events' }));
    expect(title()).toBe('Events');
  });

  it('keeps the old addresses of the sections working', () => {
    open('/configurations/categories');
    expect(title()).toBe('Topic Categories');
  });

  it('shows the overview for an address that does not exist', () => {
    open('/configurations?tab=nothing');
    expect(title()).toBe('Configurations');
  });

  it('shows others only the sections their roles are for', () => {
    open('/configurations?tab=access', ['categories.manage']);
    expect(title()).toBe('Configurations');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Events',
      'Topic Categories',
    ]);
  });

  it('opens the only section somebody has at once, without a way to an overview', () => {
    open('/configurations', ['emails.manage']);
    expect(title()).toBe('E-mail Texts');
    expect(screen.queryByRole('link', { name: 'All configurations' })).toBeNull();
  });

  it('has a switch that is on for every part of the app that people see', async () => {
    const { saved } = open('/configurations?tab=modules');
    const voting = await screen.findByRole('switch', { name: 'Voting' });
    expect(voting).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Proposals' })).not.toBeChecked();

    await userEvent.click(voting);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({ hideVoting: true, hideProposals: true });
  });

  it('does not undo what another administrator changed in the meantime', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=assembly');
    await userEvent.type(await screen.findByLabelText('Proxies that one holder can have'), '0');
    await changeElsewhere({ votingRules: { ...DEFAULT_VOTING_RULES, twoThirdsInclusive: true } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      gaRules: { maxProxies: DEFAULT_GA_RULES.maxProxies * 10 },
      votingRules: { twoThirdsInclusive: true },
    });
  });

  it('forgets a choice after saving it, so that a later save does not repeat it', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=modules');
    await userEvent.click(await screen.findByRole('switch', { name: 'Voting' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Configuration saved successfully.');
    await changeElsewhere({ hideVoting: false });
    await userEvent.click(screen.getByRole('switch', { name: 'Agenda' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]).toMatchObject({ hideVoting: false, hideAgenda: true });
  });

  it('starts at the title of the section that somebody opens', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    open('/configurations');
    await userEvent.click(screen.getByRole('link', { name: 'Topic Categories' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('saves how votes are counted together with the other assembly rules', async () => {
    const { saved } = open('/configurations?tab=assembly');
    await userEvent.click(await screen.findByRole('switch', { name: 'Leave out abstentions' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      gaRules: DEFAULT_GA_RULES,
      votingRules: {
        ...DEFAULT_VOTING_RULES,
        excludeAbstentions: !DEFAULT_VOTING_RULES.excludeAbstentions,
      },
    });
  });
});
