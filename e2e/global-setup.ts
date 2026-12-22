import { e2eEnv } from './fixtures/env.js';

interface ServiceProbe {
  name: string;
  url: string;
}

async function probeWithRetry(probe: ServiceProbe, retries = 3): Promise<void> {
  let lastError = 'unknown error';
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(probe.url, {
        signal: AbortSignal.timeout(5_000),
      });
      if (response.status === 200) {
        return;
      }
      lastError = `HTTP ${response.status} ${response.statusText}`;
    } catch (error: unknown) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }
  throw new Error(
    `[E2E global-setup] ${probe.name} unreachable at ${probe.url} after ${retries} attempts (${lastError}). ` +
      'Start dependencies with `docker compose -f compose.dev.yml up -d` and launch the GA-app server before running E2E tests.',
  );
}

export default async function globalSetup(): Promise<void> {
  const probes: ServiceProbe[] = [
    { name: 'API /health', url: `${e2eEnv.apiUrl}/health` },
    { name: 'Web SPA', url: `${e2eEnv.baseUrl}/` },
    { name: 'Fake CAS /health', url: `${e2eEnv.fakeCasUrl}/health` },
    { name: 'Mailpit /api/v1/info', url: `${e2eEnv.mailpitUrl}/api/v1/info` },
  ];

  for (const probe of probes) {
    await probeWithRetry(probe);
  }
}
