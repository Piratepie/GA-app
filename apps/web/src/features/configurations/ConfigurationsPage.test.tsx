import {
  type AdminConfiguration,
  DEFAULT_GA_RULES,
  DEFAULT_MAJORITIES,
  ESN_DEFAULT_ROLE_MAP,
  type Permission,
  type UpdateConfigurationInput,
} from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ConfigurationsPage } from './ConfigurationsPage';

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
  majorities: DEFAULT_MAJORITIES,
  hideVoting: false,
  statisticsSmallestGroup: 5,
  hideProposals: true,
  gaRules: DEFAULT_GA_RULES,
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

  it('opens on editable settings and always shows the other sections', async () => {
    open('/configurations');
    expect(title()).toBe('Settings');
    expect(await screen.findByLabelText('Name of the app')).toBeVisible();

    const menu = within(screen.getByRole('navigation', { name: 'Settings section' }));
    expect(menu.getByRole('link', { name: 'Basics' })).toHaveAttribute('aria-current', 'page');
    // Also what somebody seldom needs, such as the rules
    expect(menu.getByRole('link', { name: 'Rules' })).toBeVisible();
    await userEvent.click(menu.getByRole('link', { name: 'Privacy' }));
    expect(title()).toBe('Privacy');
    expect(menu.getByRole('link', { name: 'Privacy' })).toHaveAttribute('aria-current', 'page');

    const search = screen.getByRole('searchbox', { name: 'Find a setting' });
    await userEvent.type(search, 'majorities');
    await userEvent.click(screen.getByRole('link', { name: 'Assembly Rules' }));
    expect(title()).toBe('Assembly Rules');
    expect(screen.getByRole('link', { name: 'Rules' })).toHaveAttribute('aria-current', 'page');
    expect(search).toHaveValue('');
  });

  it('finds contact in Basics and does not repeat it in advanced appearance', async () => {
    open('/configurations?tab=general&part=contact');
    expect(await screen.findByLabelText('Organisation')).toBeVisible();
    expect(screen.queryByLabelText('Contact address')).not.toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Find a setting' });
    await userEvent.type(search, 'contact address');
    await userEvent.click(screen.getByRole('link', { name: 'App essentials' }));
    expect(await screen.findByLabelText('Contact address')).toBeVisible();
  });

  it('saves only changed essentials without leaving the portal', async () => {
    const { saved, changeElsewhere } = open('/configurations');
    const form = within(await screen.findByRole('region', { name: 'App essentials' }));
    const name = await form.findByLabelText('Name of the app');
    await userEvent.clear(name);
    await userEvent.type(name, 'Assembly desk');
    await changeElsewhere({ supportEmail: 'colleague@example.org' });
    await waitFor(() =>
      expect(form.getByLabelText('Contact address')).toHaveValue('colleague@example.org'),
    );
    await userEvent.click(form.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toEqual([{ appTitle: 'Assembly desk' }]));
    expect(title()).toBe('Settings');
  });

  it('keeps a module draft when switching settings sections', async () => {
    const { saved } = open('/configurations');
    await userEvent.click(screen.getByRole('link', { name: 'Modules' }));
    const modules = within(await screen.findByRole('region', { name: 'Parts of the App' }));
    const voting = modules.getByRole('switch', { name: 'Voting' });
    await userEvent.click(voting);
    await userEvent.click(screen.getByRole('link', { name: 'Basics' }));
    await userEvent.click(screen.getByRole('link', { name: 'Modules' }));
    expect(voting).not.toBeChecked();
    await userEvent.click(modules.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toEqual([{ hideVoting: true }]));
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
    expect(title()).toBe('Events');
    expect(screen.queryByRole('region', { name: 'App essentials' })).not.toBeInTheDocument();
    const menu = within(screen.getByRole('navigation', { name: 'Settings section' }));
    expect(menu.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Events',
      'Topic Categories',
    ]);
  });

  it('finds a setting by what it does without searching sections somebody cannot open', async () => {
    open('/configurations', ['categories.manage']);
    const search = screen.getByRole('searchbox', { name: 'Find a setting' });
    await userEvent.type(search, 'coloured labels');
    const results = within(screen.getByRole('list', { name: 'Matching settings' }));
    expect(results.getByRole('link', { name: 'Topic Categories' })).toBeVisible();
    expect(results.queryByRole('link', { name: 'Events' })).not.toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'majorities');
    expect(screen.getByText('No matching settings.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Assembly Rules' })).not.toBeInTheDocument();
  });

  it('opens the only section somebody has at once, without a way to an overview', () => {
    open('/configurations', ['emails.manage']);
    expect(title()).toBe('E-mail Texts');
    expect(screen.queryByRole('navigation', { name: 'Settings section' })).toBeNull();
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
    await userEvent.click(await screen.findByRole('tab', { name: 'Delegates' }));
    await userEvent.type(await screen.findByLabelText('Proxies that one holder can have'), '0');
    await changeElsewhere({ majorities: DEFAULT_MAJORITIES.slice(0, 2) });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({ gaRules: { maxProxies: DEFAULT_GA_RULES.maxProxies * 10 } });
  });

  it('keeps what somebody is typing when another administrator saves something', async () => {
    const { saved, changeElsewhere } = open('/configurations');
    const name = await screen.findByLabelText('Name of the app');
    await userEvent.clear(name);
    await userEvent.type(name, 'GA 2027');
    await changeElsewhere({ supportEmail: 'colleague@example.org' });
    await screen.findByDisplayValue('colleague@example.org');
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
    await userEvent.click(await screen.findByRole('tab', { name: 'Statistics' }));
    const size = await screen.findByLabelText('Smallest group with a number');
    await changeElsewhere({ statisticsSmallestGroup: 10 });
    await waitFor(() => expect(size).toHaveValue(10));
  });

  it('sends who was added or removed, and never the whole list', async () => {
    const { saved, changeElsewhere } = open('/configurations?tab=access');
    await userEvent.click(await screen.findByRole('tab', { name: 'Exceptions' }));
    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Blocked members' }),
      'troll{Enter}',
    );
    await changeElsewhere({ bannedUsers: ['other_troll'], administrators: ['admin', 'second'] });
    expect(screen.getByText('troll')).toBeVisible();
    expect(await screen.findByText('other_troll')).toBeVisible();
    await userEvent.type(screen.getByRole('textbox', { name: 'Administrators' }), 'third{Enter}');
    for (const person of ['second', 'third']) {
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
    open('/configurations');
    await userEvent.click(screen.getByRole('link', { name: 'Rules' }));
    expect(screen.getByRole('heading', { name: 'Assembly Rules', level: 1 })).toHaveFocus();
  });

  it('saves an own majority together with the rule that needs it', async () => {
    const { saved } = open('/configurations?tab=assembly');
    await userEvent.click(await screen.findByRole('tab', { name: 'Voting' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Add a majority' }));
    // The form of the new majority is the only one that is open.
    const own = within(screen.getByText('New majority').closest('details') as HTMLElement);
    await userEvent.type(own.getByLabelText('Name'), 'Three quarters');
    await userEvent.selectOptions(own.getByLabelText('What is needed'), 'At least a part');
    await userEvent.clear(own.getByLabelText('Which part'));
    await userEvent.type(own.getByLabelText('Which part'), '3');
    await userEvent.clear(own.getByLabelText('Divided by'));
    await userEvent.type(own.getByLabelText('Divided by'), '4');
    await userEvent.selectOptions(
      own.getByLabelText('Counted over'),
      'All votes, also of those who do not vote',
    );
    expect(own.getByText(/^An option needs at least 3\/4 of all votes, also of/)).toBeVisible();

    await userEvent.selectOptions(
      screen.getByLabelText('Changes to the Statutes'),
      'Three quarters',
    );
    // Now that a rule needs it, it has to stay.
    expect(own.getByRole('button', { name: 'Delete' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    const change = (saved[0] as UpdateConfigurationInput).majorities;
    const added = change?.to.at(-1);
    expect(saved[0]).toEqual({
      gaRules: { statutesMajority: added?.id },
      majorities: {
        from: DEFAULT_MAJORITIES,
        to: [
          ...DEFAULT_MAJORITIES,
          {
            id: expect.any(String),
            name: 'Three quarters',
            needed: { numerator: 3, denominator: 4 },
            isInclusive: true,
            countedOver: 'ALL_VOTES',
          },
        ],
      },
    });
  });
});
