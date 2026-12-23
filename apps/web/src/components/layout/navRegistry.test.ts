import type { AuthUser, PublicConfiguration } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { getVisibleNavItems } from './navRegistry';

const baseConfig: PublicConfiguration = {
  appTitle: 'Assembly app',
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
  hideBadges: false,
  enabledLanguages: ['en'],
  defaultLanguage: 'en',
  votingEntityLabel: 'Section',
  privacyPolicyUrl: '',
  legalEntityName: '',
  authProviders: { cas: true, dev: false },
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
    expect(keys).toEqual(['dashboard', 'topics', 'opportunities', 'voting', 'profile']);
  });

  it('includes configurations only for admins', () => {
    const keys = getVisibleNavItems(baseConfig, {
      ...baseUser,
      permissions: ['emails.manage'],
    }).map((i) => i.key);
    expect(keys).toContain('configurations');
  });

  it('respects hideQATopics, hideOpportunities, and hideVoting flags', () => {
    const keys = getVisibleNavItems(
      {
        ...baseConfig,
        hideQATopics: true,
        hideOpportunities: true,
        hideVoting: true,
      },
      baseUser,
    ).map((i) => i.key);
    expect(keys).toEqual(['dashboard', 'profile']);
  });
});
