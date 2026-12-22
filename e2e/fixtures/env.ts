export interface E2EEnv {
  readonly baseUrl: string;
  readonly apiUrl: string;
  readonly fakeCasUrl: string;
  readonly mailpitUrl: string;
  readonly databaseUrl: string;
  readonly bootstrapAdmin: string;
  readonly appLogPath: string | undefined;
  readonly workers: number;
  readonly headless: boolean;
}

function stripTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

function parseWorkers(raw: string | undefined): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

export const e2eEnv: E2EEnv = {
  baseUrl: stripTrailingSlash(process.env.E2E_BASE_URL ?? 'http://localhost:3000'),
  apiUrl: stripTrailingSlash(process.env.E2E_API_URL ?? 'http://localhost:3000'),
  fakeCasUrl: stripTrailingSlash(process.env.E2E_FAKE_CAS_URL ?? 'http://localhost:8080'),
  mailpitUrl: stripTrailingSlash(process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025'),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://assembly:assembly@localhost:5432/assembly',
  bootstrapAdmin: (process.env.E2E_BOOTSTRAP_ADMIN ?? 'admin').toLowerCase(),
  appLogPath: process.env.E2E_APP_LOG_PATH || undefined,
  workers: parseWorkers(process.env.E2E_WORKERS),
  headless: process.env.E2E_HEADLESS !== 'false',
};
