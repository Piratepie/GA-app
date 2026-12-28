import {
  type AdminConfiguration,
  DEFAULT_GA_RULES,
  DEFAULT_VOTING_RULES,
  ESN_DEFAULT_ROLE_MAP,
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
  useAppTitle: () => 'GA app',
}));

const CONFIG: Partial<AdminConfiguration> = {
  appTitle: 'GA app',
  appSubtitle: '',
  votingEntityLabel: 'Country',
  equalVoteShare: DEFAULT_GA_RULES.equalVoteShare,
  hideVoting: false,
  statisticsSmallestGroup: 5,
  hideProposals: true,
  gaRules: DEFAULT_GA_RULES,
  votingRules: DEFAULT_VOTING_RULES,
  roleMapping: ESN_DEFAULT_ROLE_MAP,
  administrators: ['admin'],
  teamAdministrators: [],
  dashboardManagers: [],
  opportunitiesManagers: [],
  bannedUsers: [],
  allowedCountries: [],
  allowedSections: [],
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

function open(path: string, as: typeof permissions = 'administrator') {
  permissions = as;
  const saved: Partial<AdminConfiguration>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (init?.method === 'PATCH') {
      const body = JSON.parse(String(init.body)) as Partial<AdminConfiguration>;
      saved.push(body);
      return json(CONFIG);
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
    expect(title()).toBe('Settings');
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
    expect(title()).toBe('Settings');
  });

  it('shows others only the sections their roles are for', () => {
    open('/configurations?tab=access', ['categories.manage']);
    expect(title()).toBe('Settings');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Events',
      'Topic Categories',
    ]);
  });

  it('opens the only section somebody has at once, without a way to an overview', () => {
    open('/configurations', ['emails.manage']);
    expect(title()).toBe('E-mail Texts');
    expect(screen.queryByRole('link', { name: 'All settings' })).toBeNull();
  });

  it('has a switch that is on for every part of the app that people see', async () => {
    const { saved } = open('/configurations?tab=modules');
    const voting = await screen.findByRole('switch', { name: 'Voting' });
    expect(voting).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Proposals' })).not.toBeChecked();

    await userEvent.click(voting);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({ hideVoting: true });
  });

  it('does not undo what another administrator changed in the meantime', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=assembly');
    await userEvent.type(await screen.findByLabelText('Proxies that one holder can have'), '0');
    await changeElsewhere({ votingRules: { ...DEFAULT_VOTING_RULES, twoThirdsInclusive: true } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({
      gaRules: { maxProxies: DEFAULT_GA_RULES.maxProxies * 10 },
      votingRules: {},
    });
  });

  it('keeps what somebody is typing when another administrator saves something', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=general');
    const name = await screen.findByLabelText('Name of the app');
    await userEvent.clear(name);
    await userEvent.type(name, 'GA 2027');
    await changeElsewhere({ appSubtitle: 'From somebody else' });
    await screen.findByDisplayValue('From somebody else');
    expect(name).toHaveValue('GA 2027');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toEqual([{ appTitle: 'GA 2027' }]));
  });

  it('asks first when removing the last country lets everybody sign in', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=access');
    await screen.findByRole('textbox', { name: 'Allowed countries' });
    await changeElsewhere({ allowedCountries: ['Italy'] });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove Italy from Allowed countries' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('dialog', { name: 'Let everybody sign in?' });
    expect(saved).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Everybody may sign in' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      allowedCountries: { add: [], remove: ['Italy'] },
      openLoginConfirmed: true,
    });
  });

  it('shows the group size that another administrator saved', async () => {
    const { changeElsewhere } = open('/configurations?tab=privacy');
    const size = await screen.findByLabelText('Smallest group with a number');
    await changeElsewhere({ statisticsSmallestGroup: 10 });
    await waitFor(() => expect(size).toHaveValue(10));
  });

  it('sends who was added or removed, and never the whole list', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=access');
    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Blocked members' }),
      'troll{Enter}',
    );
    await changeElsewhere({ bannedUsers: ['other_troll'], administrators: ['admin', 'second'] });
    await userEvent.type(screen.getByRole('textbox', { name: 'Administrators' }), 'third{Enter}');
    for (const person of ['troll', 'other_troll', 'second', 'third']) {
      expect(screen.getByText(person)).toBeInTheDocument();
    }
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove second from Administrators' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({
      bannedUsers: { add: ['troll'], remove: [] },
      administrators: { add: ['third'], remove: ['second'] },
      roleMapping: {},
    });
  });

  it('forgets a choice after saving it, so that a later save does not repeat it', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=modules');
    await userEvent.click(await screen.findByRole('switch', { name: 'Voting' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Settings saved.');
    await changeElsewhere({ hideVoting: false });
    await userEvent.click(screen.getByRole('switch', { name: 'Agenda' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]).toEqual({ hideAgenda: true });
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
    expect(saved[0]).toEqual({
      gaRules: {},
      votingRules: { excludeAbstentions: !DEFAULT_VOTING_RULES.excludeAbstentions },
    });
  });
});
