import { describe, expect, it } from 'vitest';
import { DevProvider } from '../../src/core/auth/dev-provider.js';
import { assertSafeProductionConfig, isDevAuthEnabled, parseEnv } from '../../src/env.js';
import { makeTestEnv } from '../setup/test-app.js';

describe('env & production DevProvider fail-fast guard', () => {
  it('throws when NODE_ENV=production and AUTH_PROVIDER=dev', () => {
    const env = makeTestEnv({
      NODE_ENV: 'production',
      AUTH_PROVIDER: 'dev',
      DEV_AUTH_ENABLED: 'false',
      SESSION_SECRET: 'prod-strong-secret-0123456789abcdef',
      STATS_HMAC_SECRET: 'prod-strong-stats-0123456789abcdef',
    });
    expect(() => assertSafeProductionConfig(env)).toThrow(/DevProvider/i);
  });

  it('throws when NODE_ENV=production and DEV_AUTH_ENABLED=true', () => {
    const env = makeTestEnv({
      NODE_ENV: 'production',
      AUTH_PROVIDER: 'cas',
      DEV_AUTH_ENABLED: 'true',
      SESSION_SECRET: 'prod-strong-secret-0123456789abcdef',
      STATS_HMAC_SECRET: 'prod-strong-stats-0123456789abcdef',
    });
    expect(() => assertSafeProductionConfig(env)).toThrow(/DevProvider/i);
  });

  it('throws when NODE_ENV=production and dev-* placeholder secret is used (case-insensitive & trimmed)', () => {
    for (const [sessionSecret, statsSecret] of [
      ['dev-secret-placeholder-0123456789abcdef', 'prod-strong-stats-0123456789abcdef'],
      ['DEV-secret-placeholder-0123456789abcdef', 'prod-strong-stats-0123456789abcdef'],
      ['prod-strong-secret-0123456789abcdef', 'Dev-stats-placeholder-0123456789abcdef'],
      ['   dev-secret-placeholder-0123456789abcdef', 'prod-strong-stats-0123456789abcdef'],
    ] as const) {
      const env = makeTestEnv({
        NODE_ENV: 'production',
        AUTH_PROVIDER: 'cas',
        DEV_AUTH_ENABLED: 'false',
        SESSION_SECRET: sessionSecret,
        STATS_HMAC_SECRET: statsSecret,
      });
      expect(() => assertSafeProductionConfig(env)).toThrow(/placeholder secrets/i);
    }
  });

  it('allows clean production CAS configuration and forces isDevAuthEnabled=false', () => {
    const env = makeTestEnv({
      NODE_ENV: 'production',
      AUTH_PROVIDER: 'cas',
      DEV_AUTH_ENABLED: 'false',
      SESSION_SECRET: 'prod-strong-secret-0123456789abcdef',
      STATS_HMAC_SECRET: 'prod-strong-stats-0123456789abcdef',
    });
    expect(() => assertSafeProductionConfig(env)).not.toThrow();
    expect(isDevAuthEnabled(env)).toBe(false);
    expect(() => new DevProvider(env)).toThrow(/DevProvider cannot be instantiated in production/i);
  });

  it('starts without a valid contact address, and leaves it empty', () => {
    const required = {
      DATABASE_URL: 'postgresql://localhost/assembly',
      SESSION_SECRET: 'x'.repeat(32),
      STATS_HMAC_SECRET: 'x'.repeat(32),
    };
    for (const CONTACT_EMAIL of [undefined, '', 'not an address']) {
      expect(parseEnv({ ...required, CONTACT_EMAIL }).CONTACT_EMAIL).toBe('');
    }
    expect(parseEnv({ ...required, CONTACT_EMAIL: 'ga@example.org' }).CONTACT_EMAIL).toBe(
      'ga@example.org',
    );
  });
});
