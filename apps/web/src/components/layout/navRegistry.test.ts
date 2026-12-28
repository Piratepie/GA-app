import {
  type AuthUser,
  DEFAULT_GA_RULES,
  DEFAULT_MAJORITIES,
  type PublicConfiguration,
} from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import {
  getVisibleNavItems,
  LAPTOP_PLACES,
  PHONE_PLACES,
  phonePlaces,
  splitNavItems,
} from './navRegistry';

const baseConfig: PublicConfiguration = {
  appTitle: 'GA app',
  appSubtitle: '',
  supportEmail: '',
  appLogoMediaId: null,
  appLogoUrl: null,
  appLogoDarkMediaId: null,
  appLogoDarkUrl: null,
  timezone: 'Europe/Brussels',
  usersOriginDisplay: 'section',
  hideQATopics: false,
  hideOpportunities: false,
  hideVoting: false,
  hideAgenda: false,
  hideProposals: false,
  hideBadges: false,
  hidePush: false,
  enabledLanguages: ['en'],
  defaultLanguage: 'en',
  votingEntityLabel: 'Section',
  equalVoteShare: DEFAULT_GA_RULES.equalVoteShare,
  majorities: DEFAULT_MAJORITIES,
  privacyPolicyUrl: '',
  legalEntityName: '',
  authProviders: { cas: true, oauth: false, dev: false },
};

const baseUser: AuthUser = {
  id: 'member',
  email: 'member@esn.org',
  firstName: 'Maya',
  lastName: 'Member',
  roles: ['local.member'],
  appRoles: ['LOCAL_LEVEL'],
  sectionCode: 'NL-AMST-ESN',
  section: 'ESN Amsterdam',
  country: 'Netherlands',
  origin: 'ESN Amsterdam',
  avatarUrl: null,
  isAdmin: false,
  isDashboardManager: false,
  isOpportunitiesManager: false,
  isBanned: false,
  permissions: [],
  emailNotificationsEnabled: true,
  preferredLocale: null,
};

describe('getVisibleNavItems', () => {
  it('shows all non-admin items when all modules are enabled', () => {
    const keys = getVisibleNavItems(baseConfig, baseUser).map((i) => i.key);
    expect(keys).toEqual([
      'dashboard',
      'now',
      'news',
      'calendar',
      'agenda',
      'proposals',
      'topics',
      'opportunities',
      'voting',
      'decisions',
      'links',
      'legal',
    ]);
  });

  it('shows the statistics to people who may see them', () => {
    const keys = getVisibleNavItems(baseConfig, {
      ...baseUser,
      permissions: ['statistics.view'],
    }).map((i) => i.key);
    expect(keys).toContain('statistics');
  });

  it('includes configurations only for admins', () => {
    const keys = getVisibleNavItems(baseConfig, {
      ...baseUser,
      permissions: ['emails.manage'],
    }).map((i) => i.key);
    expect(keys).toContain('configurations');
  });

  it('leaves out the modules that are switched off', () => {
    const keys = getVisibleNavItems(
      {
        ...baseConfig,
        hideAgenda: true,
        hideProposals: true,
        hideQATopics: true,
        hideOpportunities: true,
        hideVoting: true,
      },
      baseUser,
    ).map((i) => i.key);
    expect(keys).toEqual(['dashboard', 'news', 'calendar', 'decisions', 'links', 'legal']);
  });
});

describe('splitNavItems', () => {
  const items = getVisibleNavItems(baseConfig, { ...baseUser, permissions: ['emails.manage'] });

  it('keeps the most important items in the bar and the rest under "More", in menu order', () => {
    const { bar, more } = splitNavItems(items, PHONE_PLACES);
    expect(bar).toHaveLength(PHONE_PLACES - 1);
    expect(bar[0]?.key).toBe('dashboard');
    expect(more.map((item) => item.key)).toContain('configurations');
    expect(items.filter((item) => bar.includes(item) || more.includes(item))).toEqual(items);
    expect(more).toEqual(items.filter((item) => more.includes(item)));
  });

  it.each([PHONE_PLACES, LAPTOP_PLACES])(
    'has the opportunities in a bar of %i places, before the calendar',
    (places) => {
      const { bar, more } = splitNavItems(items, places);
      expect(bar.map((item) => item.key)).toContain('opportunities');
      expect(more.map((item) => item.key)).toContain('calendar');
    },
  );

  it('has no "More" when everything fits', () => {
    const few = items.slice(0, PHONE_PLACES);
    expect(splitNavItems(few, PHONE_PLACES)).toEqual({ bar: few, more: [] });
  });
});

describe('phonePlaces', () => {
  it('has all places on every common phone, and fewer when the text is larger', () => {
    expect(phonePlaces(360, 16)).toBe(PHONE_PLACES);
    expect(phonePlaces(430, 16)).toBe(PHONE_PLACES);
    expect(phonePlaces(390, 32)).toBe(3);
    expect(phonePlaces(195, 32)).toBe(2);
  });
});
