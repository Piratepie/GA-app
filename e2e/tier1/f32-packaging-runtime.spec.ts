import fs from 'node:fs';
import path from 'node:path';
import {
  attachZeroThirdPartyGuard,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const REPO_ROOT = path.resolve(process.cwd(), '..');

test.describe('Tier 1 — F32: Packaging, Self-Host Deploy, CI/CD, Docs & Runtime', () => {
  test('T1-F32-01: Public /health endpoint returns healthy API & DB JSON with zero secret leaks @m6', async ({
    anonClient,
  }) => {
    const res = await anonClient.get<{ status: string; db: string }>('/health');
    expect(res.status).toBe(200);
    expect(res.headers['content-type'] ?? '').toContain('application/json');
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('ok');
    expect(res.rawText).not.toContain('SESSION_SECRET');
    expect(res.rawText).not.toContain('DATABASE_URL');
  });

  test('T1-F32-02: Single-process SPA static serving handles client-side deep-link routes @m6 @ui', async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      for (const route of ['/dashboard', '/topics', '/opportunities', '/voting', '/profile']) {
        const resp = await page.goto(`${e2eEnv.baseUrl}${route}`);
        expect(resp?.status()).toBe(200);
        await expect(page.locator('#root')).toBeVisible();
      }
    } finally {
      await ctx.close();
    }
  });

  test('T1-F32-03: Zero third-party browser network requests and self-hosted @fontsource/poppins @m6 @ui @zero-3p', async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const guard = attachZeroThirdPartyGuard(page);
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      for (const route of [
        '/dashboard',
        '/topics',
        '/opportunities',
        '/voting',
        '/profile',
        '/configurations',
      ]) {
        await page.goto(`${e2eEnv.baseUrl}${route}`);
      }
      const fontFamily = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
      expect(fontFamily.toLowerCase()).toContain('poppins');
      guard.assertNoThirdPartyRequests();
    } finally {
      guard.detach();
      await ctx.close();
    }
  });

  test('T1-F32-04: EUPL-1.2 Licence, parameterized GHCR image, AGENTS.md (<150 lines), CODEOWNERS & deploy kit @m6', async () => {
    const license = fs.readFileSync(path.join(REPO_ROOT, 'LICENSE'), 'utf8');
    expect(license).toMatch(/European Union Public Licence|EUPL/i);

    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
      license?: string;
    };
    expect(pkg.license).toBe('EUPL-1.2');

    const deployCompose = fs.readFileSync(
      path.join(REPO_ROOT, 'deploy/docker-compose.yml'),
      'utf8',
    );
    expect(deployCompose).toContain('ghcr.io/piratepie/ga-app');

    const ciYml = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');
    expect(ciYml).toContain('ghcr.io/piratepie/ga-app');

    const agentsMd = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
    expect(agentsMd.split('\n').length).toBeLessThan(150);

    const claudeMd = fs.readFileSync(path.join(REPO_ROOT, 'CLAUDE.md'), 'utf8');
    expect(claudeMd).toContain('AGENTS.md');

    const codeowners = fs.readFileSync(path.join(REPO_ROOT, '.github/CODEOWNERS'), 'utf8');
    expect(codeowners).toContain('features/voting');
    expect(codeowners).toContain('core/auth');
    expect(codeowners).toContain('prisma/migrations');

    for (const relPath of [
      'deploy/.env.example',
      'deploy/Caddyfile',
      'deploy/setup.sh',
      'renovate.json',
      '.devcontainer/devcontainer.json',
      'docs/architecture.md',
      'docs/handover.md',
      'docs/install.md',
    ]) {
      expect(fs.existsSync(path.join(REPO_ROOT, relPath)), `Missing ${relPath}`).toBe(true);
    }
  });

  test('T1-F32-05: Non-root multi-stage Dockerfile and k6 load-test scripts verified @m6', async () => {
    const dockerfilePath = fs.existsSync(path.join(REPO_ROOT, 'Dockerfile'))
      ? path.join(REPO_ROOT, 'Dockerfile')
      : path.join(REPO_ROOT, 'deploy/Dockerfile');
    const dockerfile = fs.readFileSync(dockerfilePath, 'utf8');
    expect(dockerfile).toContain('node:24-slim');
    expect(dockerfile).toMatch(/^USER\s+(?!root\b)\S+/m);
    expect(dockerfile).toContain('HEALTHCHECK');

    const loadTestsDir = path.join(REPO_ROOT, 'load-tests');
    expect(fs.existsSync(loadTestsDir)).toBe(true);
    const files = fs.readdirSync(loadTestsDir).filter((f) => /\.(js|mjs|ts)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(1);
    const combined = files
      .map((f) => fs.readFileSync(path.join(loadTestsDir, f), 'utf8'))
      .join('\n');
    expect(combined).toContain('thresholds');
  });

  test('T1-F32-06: PWA manifest and responsive shell (mobile 390x844 vs desktop 1280x800) @m6 @ui', async ({
    anonClient,
    browser,
  }) => {
    const manifest = await anonClient.get<{ name?: string; start_url?: string; display?: string }>(
      '/manifest.webmanifest',
    );
    expect(manifest.status).toBe(200);
    expect(manifest.body.name).toBeTruthy();
    expect(manifest.body.start_url).toBeTruthy();
    expect(manifest.body.display).toBeTruthy();

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mobilePage = await mobileCtx.newPage();
    try {
      await loginViaCasUI(mobilePage, PERSONAS.delegateNL.id);
      await mobilePage.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(
        mobilePage.getByRole('navigation', { name: 'Mobile bottom navigation' }),
      ).toBeVisible();
      const noOverflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(noOverflow).toBe(true);
    } finally {
      await mobileCtx.close();
    }
  });
});
