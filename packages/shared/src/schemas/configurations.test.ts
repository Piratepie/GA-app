import { describe, expect, it } from 'vitest';
import { DEFAULT_VOTING_RULES, ESN_DEFAULT_ROLE_MAP } from '../constants/index.js';
import { UpdateConfigurationSchema } from './configurations.js';

function makeValidConfig() {
  return {
    appTitle: 'Assembly app',
    appSubtitle: 'Spring GA',
    supportEmail: 'support@esn.org',
    appLogoMediaId: null,
    appLogoDarkMediaId: null,
    timezone: 'Europe/Brussels',
    usersOriginDisplay: 'section' as const,
    hideQATopics: false,
    hideOpportunities: false,
    hideVoting: false,
    hideAgenda: false,
    hideProposals: false,
    hideBadges: false,
    enabledLanguages: ['en'],
    defaultLanguage: 'en',
    votingEntityLabel: 'Section',
    privacyPolicyUrl: 'https://esn.org/privacy',
    legalEntityName: 'ESN AISBL',
    administrators: ['admin'],
    dashboardManagers: [],
    opportunitiesManagers: [],
    bannedUsers: [],
    allowedCountries: [],
    allowedSections: [],
    roleMapping: ESN_DEFAULT_ROLE_MAP,
    votingRules: { ...DEFAULT_VOTING_RULES },
  };
}

describe('UpdateConfigurationSchema validation hardening', () => {
  it('accepts a valid configuration payload', () => {
    const res = UpdateConfigurationSchema.safeParse(makeValidConfig());
    expect(res.success).toBe(true);
  });

  it('rejects invalid IANA timezones', () => {
    const res = UpdateConfigurationSchema.safeParse({
      ...makeValidConfig(),
      timezone: 'Mars/Olympus_Mons',
    });
    expect(res.success).toBe(false);
  });

  it('rejects privacyPolicyUrl with spaces, CRLF, control chars, or non-http(s) protocol', () => {
    for (const badUrl of [
      'http://evil.com\r\nX-Injected: 1',
      'http://evil.com/path\x00null',
      'http://evil.com/path\x7fdel',
      'http://not a valid url',
      'javascript:alert(1)',
      'ftp://files.example.org/privacy.pdf',
    ]) {
      const res = UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        privacyPolicyUrl: badUrl,
      });
      expect(res.success, `Expected ${JSON.stringify(badUrl)} to be rejected`).toBe(false);
    }
  });

  it('rejects defaultLanguage not included in enabledLanguages', () => {
    const res = UpdateConfigurationSchema.safeParse({
      ...makeValidConfig(),
      enabledLanguages: ['en'],
      defaultLanguage: 'fr',
    });
    expect(res.success).toBe(false);
  });

  it('rejects oversized arrays and oversized string items', () => {
    const tooManyManagers = Array.from({ length: 201 }, (_, i) => `user_${i}`);
    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        dashboardManagers: tooManyManagers,
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        dashboardManagers: ['a'.repeat(121)],
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        enabledLanguages: Array.from({ length: 21 }, (_, i) => `l${i}`),
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        roleMapping: {
          ...ESN_DEFAULT_ROLE_MAP,
          NATIONAL_BOARD: Array.from({ length: 51 }, (_, i) => `national.role_${i}`),
        },
      }).success,
    ).toBe(false);
  });

  it('rejects non-locale language codes, oversized supportEmail, and empty roleMapping arrays', () => {
    for (const badLocale of ['../etc', 'en\r\nxx', ' en ', 'en\n', 'e', 'en-12345']) {
      expect(
        UpdateConfigurationSchema.safeParse({
          ...makeValidConfig(),
          enabledLanguages: ['en', badLocale],
        }).success,
        `Expected enabledLanguages with ${JSON.stringify(badLocale)} to fail`,
      ).toBe(false);

      expect(
        UpdateConfigurationSchema.safeParse({
          ...makeValidConfig(),
          enabledLanguages: [badLocale],
          defaultLanguage: badLocale,
        }).success,
        `Expected defaultLanguage ${JSON.stringify(badLocale)} to fail`,
      ).toBe(false);
    }

    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        enabledLanguages: ['en', 'en-US', 'es-419'],
        defaultLanguage: 'en-US',
      }).success,
    ).toBe(true);

    const longEmail = `${'a'.repeat(245)}@example.org`;
    expect(longEmail.length).toBeGreaterThan(254);
    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        supportEmail: longEmail,
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        ...makeValidConfig(),
        roleMapping: {
          ...ESN_DEFAULT_ROLE_MAP,
          LOCAL_LEVEL: [],
        },
      }).success,
    ).toBe(false);
  });
});
