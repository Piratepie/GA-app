import { describe, expect, it } from 'vitest';
import { ESN_DEFAULT_ROLE_MAP } from '../constants/index.js';
import { UpdateConfigurationSchema } from './configurations.js';

describe('UpdateConfigurationSchema validation hardening', () => {
  it('adds nothing to what somebody sent, because that would overwrite a setting', () => {
    const changes = [
      {},
      { appTitle: 'GA 2027' },
      { gaRules: {}, votingRules: {}, roleMapping: {} },
      { gaRules: { maxProxies: 3 } },
    ];
    for (const change of changes) expect(UpdateConfigurationSchema.parse(change)).toEqual(change);
  });

  it('refuses a setting that does not exist', () => {
    expect(UpdateConfigurationSchema.safeParse({ appTitel: 'GA 2027' }).success).toBe(false);
  });

  it('rejects invalid IANA timezones', () => {
    const res = UpdateConfigurationSchema.safeParse({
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
        privacyPolicyUrl: badUrl,
      });
      expect(res.success, `Expected ${JSON.stringify(badUrl)} to be rejected`).toBe(false);
    }
  });

  it('rejects oversized arrays and oversized string items', () => {
    const tooManyManagers = Array.from({ length: 201 }, (_, i) => `user_${i}`);
    expect(
      UpdateConfigurationSchema.safeParse({
        dashboardManagers: { add: tooManyManagers },
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        dashboardManagers: { add: ['a'.repeat(121)] },
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        enabledLanguages: Array.from({ length: 21 }, (_, i) => `l${i}`),
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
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
          enabledLanguages: ['en', badLocale],
        }).success,
        `Expected enabledLanguages with ${JSON.stringify(badLocale)} to fail`,
      ).toBe(false);

      expect(
        UpdateConfigurationSchema.safeParse({
          enabledLanguages: [badLocale],
          defaultLanguage: badLocale,
        }).success,
        `Expected defaultLanguage ${JSON.stringify(badLocale)} to fail`,
      ).toBe(false);
    }

    expect(
      UpdateConfigurationSchema.safeParse({
        enabledLanguages: ['en', 'en-US', 'es-419'],
        defaultLanguage: 'en-US',
      }).success,
    ).toBe(true);

    const longEmail = `${'a'.repeat(245)}@example.org`;
    expect(longEmail.length).toBeGreaterThan(254);
    expect(
      UpdateConfigurationSchema.safeParse({
        supportEmail: longEmail,
      }).success,
    ).toBe(false);

    expect(
      UpdateConfigurationSchema.safeParse({
        roleMapping: {
          ...ESN_DEFAULT_ROLE_MAP,
          LOCAL_LEVEL: [],
        },
      }).success,
    ).toBe(false);
  });
});
