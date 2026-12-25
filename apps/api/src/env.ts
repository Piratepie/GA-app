import { z } from 'zod';

/** Docker Compose passes a setting that is not filled in as an empty text. */
const optionalText = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const EnvFieldsSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1),
  APP_ORIGIN: z.url().default('http://localhost:5173'),
  API_ORIGIN: z.url().optional(),
  AUTH_PROVIDER: z.enum(['cas', 'dev']).default('cas'),
  DEV_AUTH_ENABLED: z.enum(['true', 'false']).optional(),
  CAS_URL: z.url().default('https://accounts.esn.org/cas'),
  CAS_VALIDATE_PATH: z
    .enum(['/serviceValidate', '/p3/serviceValidate'])
    .default('/p3/serviceValidate'),
  // Login with OAuth 2.0, next to the CAS login. On when both the ID and the secret are filled in.
  OAUTH_URL: z.url().default('https://accounts.esn.org/oauth'),
  OAUTH_CLIENT_ID: optionalText,
  OAUTH_CLIENT_SECRET: optionalText,
  // Only the tests use another server
  GOOGLE_CALENDAR_URL: z.url().default('https://calendar.google.com'),
  BOOTSTRAP_ADMIN: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .optional(),
  // Shown to everybody. Used once, when the database is new; after that administrators change them
  // in the app. An address that is not valid is left out, and the dashboard asks for it.
  ORGANISATION_NAME: z.string().trim().max(160).catch(''),
  CONTACT_EMAIL: z.string().trim().pipe(z.email().max(254)).catch(''),
  SESSION_SECRET: z.string().trim().min(32),
  // The practice GA uses another name, so that signing in there leaves the real sign-in alone.
  SESSION_COOKIE_NAME: z.string().default('ga_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  STATS_HMAC_SECRET: z.string().trim().min(32),
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./data/files'),
  SMTP_URL: z.string().optional(),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('ESN Assembly <no-reply@localhost>'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  STATIC_WEB_DIR: z.string().optional(),
  // Set to true only behind a reverse proxy that overwrites X-Forwarded-For (such as the bundled Caddy).
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  JOBS_ENABLED: z.enum(['true', 'false']).default('true'),
});

export const EnvSchema = EnvFieldsSchema.refine(
  (env) => Boolean(env.OAUTH_CLIENT_ID) === Boolean(env.OAUTH_CLIENT_SECRET),
  {
    path: ['OAUTH_CLIENT_SECRET'],
    message: 'Fill in both OAUTH_CLIENT_ID and OAUTH_CLIENT_SECRET, or leave both empty',
  },
);

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(raw: Record<string, string | undefined> = process.env): Env {
  return EnvSchema.parse(raw);
}

export function assertSafeProductionConfig(env: Env): void {
  if (env.NODE_ENV !== 'production') {
    return;
  }
  if (env.AUTH_PROVIDER === 'dev' || env.DEV_AUTH_ENABLED === 'true') {
    throw new Error(
      'SECURITY VIOLATION: DevProvider (AUTH_PROVIDER=dev or DEV_AUTH_ENABLED=true) is strictly forbidden when NODE_ENV=production.',
    );
  }
  if (isOAuthEnabled(env) && !env.OAUTH_URL.startsWith('https://')) {
    throw new Error(
      'SECURITY VIOLATION: OAUTH_URL must start with https:// when NODE_ENV=production, because the client secret is sent to it.',
    );
  }
  if (
    env.SESSION_SECRET.trim().toLowerCase().startsWith('dev-') ||
    env.STATS_HMAC_SECRET.trim().toLowerCase().startsWith('dev-')
  ) {
    throw new Error(
      'SECURITY VIOLATION: Development placeholder secrets (dev-*) are forbidden when NODE_ENV=production.',
    );
  }
}

export function isOAuthEnabled(env: Env): boolean {
  return Boolean(env.OAUTH_CLIENT_ID && env.OAUTH_CLIENT_SECRET);
}

export function isDevAuthEnabled(env: Env): boolean {
  if (env.NODE_ENV === 'production') {
    return false;
  }
  return env.AUTH_PROVIDER === 'dev' || env.DEV_AUTH_ENABLED === 'true';
}
