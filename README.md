# ESN Assembly v2 (`GA-app`)

A clean-room, open-source (**EUPL-1.2**) rebuild of the Erasmus Student Network (ESN) General Assembly web platform — delivering full v1 feature parity plus built-in statutory voting, real-time plenary walls, Q&A, opportunities, badges, and pseudonymised engagement analytics.

Designed for **single-instance-per-National-Organisation (NO)** self-hosting: one container + PostgreSQL 18 + Caddy reverse proxy, zero cloud vendor lock-in, WCAG 2.1 AA accessibility, and zero third-party browser network requests.

---

## Try It Online

[![Try it in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Piratepie/GA-app?quickstart=1&devcontainer_path=.devcontainer%2Fdemo%2Fdevcontainer.json)

This button starts your own copy of the app in the browser, with test accounts and a made-up assembly. There is nothing to install, but you need a free GitHub account. It takes a few minutes to start and uses the free Codespaces hours of your own account. Nothing in it is real, so click on anything you like. [`docs/online-demo.md`](./docs/online-demo.md) explains how to sign in and what to try.

This is a community project, not an official ESN website.

---

## Features & Milestone Roadmap

| Milestone                                    | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Status            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **M1 — Foundation, Auth & Configurations**   | Monorepo, 37-table PostgreSQL 18 / Prisma 7 schema, CAS 2/3 (`CasProvider`) + local `DevProvider` (prod-blocked) + `fake-cas`, revocable PG sessions, live DB permissions, ESN role mapping, public/admin config, 8 editable MJML email templates, module registry (`MODULE_TOGGLE_MAP` / `requireModuleEnabled`) feature toggles, local file storage + inline `sharp` thumbnails, Categories & Events CRUD, SSE `RealtimeHub`, `pg-boss` worker bootstrap, mobile-first React 19 SPA | **Done** (`main`) |
| **E2E Suite — Independent Opaque-Box Tests** | 102 Playwright/API specs (Tiers 1–4, 405 tests) covering all 32 features, all 8 CI invariants, WCAG 2.1 AA, and zero third-party requests                                                                                                                                                                                                                                                                                                                                             | **Done**          |
| **M2 — In-App Voting**                       | `FORM_SECRET`, `FORM_PUBLIC`, `IMMEDIATE` (show-of-hands), and 30s rotating-QR `ROLL_CALL`; integer weights, proxies, ExcelJS voter rolls & result exports, live scrutineer SSE cockpit, ticket reassignment audit trail, 128-bit guest voting codes/QR, atomic secret/public ballot transactions, exact BigInt majority math (`SIMPLE`, `TWO_THIRDS`, `RELATIVE`)                                                                                                                    | **Done**          |
| **M3 — Live Wall & Projector Mode**          | `LIVE` topics with `< 1s` SSE updates, 2-column Questions & Appreciations wall, signed & anonymous-to-attendees messages (internal moderation + atomic delete-and-ban), full-screen Projector Mode + QR                                                                                                                                                                                                                                                                               | **Done**          |
| **M4 — Standard Q&A & Opportunities**        | `STANDARD` Q&A topics with Tiptap rich text, PostgreSQL `tsvector` FTS, related topics, drafts (365d TTL), auto-close (`pg-boss`), `.xlsx` export, Opportunities & Applications with private attachments, review emails, and promote-to-topic                                                                                                                                                                                                                                         | **Done**          |
| **M5 — Dashboard, Profile, Badges & Stats**  | Communications, Deadlines, Useful Links, Pending Votes banner, scheduled notifications, ESN Profile, 35 built-in clean-room SVG badges (25 given automatically) + custom badges, HMAC-SHA256 engagement statistics + daily retention cleanup                                                                                                                                                                                                                                          | **Done**          |
| **M6 — Packaging, CI/CD & Load Testing**     | Multi-arch non-root Dockerfile (`ghcr.io/piratepie/ga-app`), `deploy/` Compose + Caddy + `setup.sh`, `.devcontainer/`, GitHub Actions CI + CODEOWNERS, `k6` load test (1,000 voters + 1,000 SSE)                                                                                                                                                                                                                                                                                      | **Done**          |

For the complete feature inventory (`#1`–`#32`), locked architectural decisions, and live handoff status, see [`docs/HANDOFF.md`](./docs/HANDOFF.md).

---

## Tech Stack

- **Runtime**: Node.js 24 LTS (`>=24.0.0`), pnpm 10+ workspaces (`>=10.0.0`), strict TypeScript (`5.9`)
- **Backend (`apps/api`)**: Hono 5 (`@hono/zod-openapi`), PostgreSQL 18 + Prisma 7 (`@prisma/adapter-pg`), `pg-boss` job queue, Hono `streamSSE`, Nodemailer + MJML + Handlebars, `sharp` inline image thumbnails, Pino structured logging
- **Frontend (`apps/web`)**: React 19, Vite 8, React Router 8, TanStack Query 5, React Hook Form + Zod 4, `shadcn/ui` (`@base-ui/react`) + Tailwind CSS v4, `i18next` (`en` + NO translation scaffolding), self-hosted `@fontsource/lato` and `@fontsource/oswald`
- **Quality & Guardrails**: Biome (`@biomejs/biome`), `dependency-cruiser`, Vitest + Testcontainers + `fast-check`, Playwright + `@axe-core/playwright`

---

## Monorepo Layout

```text
GA-app/
├── apps/
│   ├── api/                 # Hono REST + SSE API, Prisma 7 schema/migrations/seed, pg-boss jobs
│   └── web/                 # Mobile-first React 19 + Vite SPA + Playwright M1 smoke suite
├── packages/
│   ├── shared/              # Shared Zod schemas, permission helpers, BigInt voting math, constants
│   └── test-utils/          # DB factories, Testcontainers PG 18 helper, Fake CAS test helper
├── fake-cas/                # Lightweight CAS 2/3 identity provider container for dev & E2E
├── e2e/                     # Opaque-box Playwright/API suite
├── deploy/                  # Everything a server needs: Compose, Caddy, setup and backup scripts
├── load-tests/              # k6 test with 1,000 voters
├── docs/                    # Architecture, installation, handover and decisions
├── Dockerfile               # The image that serves API and web app
├── compose.dev.yml          # Local PostgreSQL 18, Mailpit, and Fake CAS stack
├── compose.local.yml        # The whole app on your own computer, to try it out
├── biome.json               # Formatter & linter configuration
├── .dependency-cruiser.cjs  # Strict module boundary rules
└── LICENSE                  # European Union Public Licence v1.2 (EUPL-1.2)
```

---

## Try It on Your Own Computer

With only Docker installed, `docker compose -f compose.local.yml up --build` starts the whole app with example accounts on <http://localhost:3000>. [`docs/try-locally.md`](./docs/try-locally.md) has the steps for Windows and a tour of the features.

---

## Quick Start (Local Development)

### Prerequisites

- **Node.js 24 LTS** (`node -v` → `>=24.0.0`)
- **pnpm 10+** (`pnpm -v` → `>=10.0.0`)
- **Docker** & **Docker Compose** (for PostgreSQL 18, Mailpit, and Fake CAS)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Start Local Infrastructure

```bash
pnpm dev:infra
```
This starts the services defined in `compose.dev.yml`:

| Service    | Container Image / Build  | Default Port(s)                                                      | Purpose                                                           |
| ---------- | ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `postgres` | `postgres:18`            | `5432` (`POSTGRES_PORT`)                                             | PostgreSQL 18 (`assembly` / `assembly` / DB `assembly`)           |
| `mailpit`  | `axllent/mailpit:latest` | SMTP `1025` (`MAILPIT_SMTP_PORT`), UI/API `8025` (`MAILPIT_UI_PORT`) | Local SMTP sink & web UI (`http://localhost:8025`)                |
| `fake-cas` | `./fake-cas`             | `8080` (`FAKE_CAS_PORT`)                                             | Local CAS 2/3 login & ticket validation (`http://localhost:8080`) |

### 3. Configure Environment Variables

Export the required environment variables in Bash (on Windows, use WSL or Git Bash; or load them via your shell / `.env` runner — note that `apps/api/src/index.ts` reads directly from `process.env` and does not auto-load `.env` files):

```bash
export DATABASE_URL="postgresql://assembly:assembly@localhost:5432/assembly"
export SESSION_SECRET="dev-session-secret-change-me-at-least-32-chars"
export STATS_HMAC_SECRET="dev-stats-hmac-secret-change-me-at-least-32-chars"
export CAS_URL="http://localhost:8080"
export APP_ORIGIN="http://localhost:5173"
export AUTH_PROVIDER="dev"          # Use "cas" to test Fake CAS exclusively, or set DEV_AUTH_ENABLED=true for both
export DEV_AUTH_ENABLED="true"
export BOOTSTRAP_ADMIN="admin"
```

### 4. Generate Prisma Client, Migrate & Seed

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```
`pnpm db:seed` initializes the default `AppConfiguration`, all 35 built-in badges, all 8 default English MJML email templates, sample event/categories, and 11 development personas (in non-production or when `SEED_DEV_USERS=true`):

| Username          | Role / Persona                                                      | Country / Section            |
| ----------------- | ------------------------------------------------------------------- | ---------------------------- |
| `admin`           | Administrator (`international.president`, `international.cnradmin`) | Belgium — ESN International  |
| `dashboard_mgr`   | Dashboard Manager                                                   | Netherlands — ESN Amsterdam  |
| `opp_mgr`         | Opportunities Manager                                               | Italy — ESN Milano           |
| `scrutineer`      | Scrutineer / Secretary                                              | Netherlands — ESN Utrecht    |
| `voter_nl`        | National board, Voting Delegate in the guided tour                  | Netherlands — ESN Groningen  |
| `rep_nl`          | National board, represents the same country without the vote        | Netherlands — ESN Maastricht |
| `voter_it`        | National board, Voting Delegate in the guided tour                  | Italy — ESN Bologna          |
| `delegate_nl`     | Local Delegate                                                      | Netherlands — ESN Leiden     |
| `delegate_it`     | Local Delegate                                                      | Italy — ESN Roma             |
| `banned_user`     | Banned User (`isBanned: true`)                                      | Spain — ESN Madrid           |
| `restricted_user` | Delegate (for country/section filter testing)                       | Germany — ESN Berlin         |

### 5. Run API & Web Dev Servers

```bash
pnpm dev
```

- **Web SPA**: `http://localhost:5173` (Vite proxies `/api` and `/health` to `VITE_API_ORIGIN`, defaulting to `http://localhost:3000`)
- **API & Health**: `http://localhost:3000` (`GET /health`, `/api/v1/*`)
- **Mailpit Inbox**: `http://localhost:8025`
- **Fake CAS**: `http://localhost:8080`

### Dev Login vs. Fake CAS Login

- **Fake CAS (CAS 2/3)**: Always enabled. Clicking **Sign in with ESN Accounts** redirects to `${CAS_URL}/login`, where Fake CAS lets you pick any of the 8 seeded personas (or type any configured username from `fake-cas/users.json`) and completes a real CAS ticket validation round-trip (`/p3/serviceValidate`).
- **Fake OAuth login**: The same server also plays the OAuth login. Set `OAUTH_URL=http://localhost:8080/oauth`, `OAUTH_CLIENT_ID=practice-client` and `OAUTH_CLIENT_SECRET=practice-secret` to try it.
- **Dev Login (`DevProvider`)**: Available in non-production environments when `AUTH_PROVIDER=dev` or `DEV_AUTH_ENABLED=true`. **Hard-blocked at startup** when `NODE_ENV=production` (the API refuses to start if `AUTH_PROVIDER=dev`, `DEV_AUTH_ENABLED=true`, or `dev-*` secrets are configured in production).

When finished, tear down local containers with:

```bash
pnpm dev:infra:down
```

---

## Environment Variables Reference

Validated strictly at startup by Zod in `apps/api/src/env.ts`:

| Variable              | Required | Default                             | Description                                                                                                       |
| --------------------- | -------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`            | No       | `development`                       | `development`, `test`, or `production`                                                                            |
| `PORT`                | No       | `3000`                              | HTTP listen port (`1`–`65535`)                                                                                    |
| `HOST`                | No       | `0.0.0.0`                           | HTTP bind address                                                                                                 |
| `DATABASE_URL`        | **Yes**  | —                                   | PostgreSQL 18 connection URI                                                                                      |
| `APP_ORIGIN`          | No       | `http://localhost:5173`             | Public browser origin (used for strict CORS and redirects)                                                        |
| `API_ORIGIN`          | No       | _(uses `APP_ORIGIN`)_               | Optional external API origin for CAS callback URL construction                                                    |
| `AUTH_PROVIDER`       | No       | `cas`                               | `cas` or `dev` (`dev` forbidden when `NODE_ENV=production`)                                                       |
| `DEV_AUTH_ENABLED`    | No       | _(unset)_                           | `true` or `false` — enables Dev Login alongside CAS in non-prod (forbidden in prod)                               |
| `CAS_URL`             | No       | `https://accounts.esn.org/cas`      | CAS 2/3 server base URL (`http://localhost:8080` with `fake-cas`)                                                 |
| `OAUTH_URL`           | No       | `https://accounts.esn.org/oauth`    | OAuth 2.0 server base URL (`http://localhost:8080/oauth` with `fake-cas`); HTTPS required in production           |
| `OAUTH_CLIENT_ID`     | No       | _(unset)_                           | Fill in together with the secret to offer the OAuth login too; see [`docs/oauth-login.md`](./docs/oauth-login.md) |
| `OAUTH_CLIENT_SECRET` | No       | _(unset)_                           | Belongs to `OAUTH_CLIENT_ID`; keep it out of Git                                                                  |
| `CAS_VALIDATE_PATH`   | No       | `/p3/serviceValidate`               | `/serviceValidate` or `/p3/serviceValidate`                                                                       |
| `BOOTSTRAP_ADMIN`     | No       | _(unset)_                           | Lowercased username auto-promoted to admin on login                                                               |
| `ORGANISATION_NAME`   | No       | _(unset)_                           | Who runs the app, shown to everybody; read once, when the database is new                                         |
| `CONTACT_EMAIL`       | No       | _(unset)_                           | Where people can ask questions; read once, when the database is new                                               |
| `SESSION_SECRET`      | **Yes**  | —                                   | Min 32 chars; `dev-*` prefix forbidden in production                                                              |
| `SESSION_TTL_DAYS`    | No       | `7`                                 | Sliding session lifetime in days (`1`–`30`)                                                                       |
| `STATS_HMAC_SECRET`   | **Yes**  | —                                   | Min 32 chars for pseudonymised stats hashing; `dev-*` forbidden in prod                                           |
| `STORAGE_DRIVER`      | No       | `local`                             | File storage backend (`local`)                                                                                    |
| `STORAGE_LOCAL_DIR`   | No       | `./data/files`                      | Root directory for uploaded media and private attachments                                                         |
| `SMTP_URL`            | No       | _(unset)_                           | Full SMTP connection URL (overrides host/port/user/pass when set)                                                 |
| `SMTP_HOST`           | No       | `localhost`                         | SMTP server host                                                                                                  |
| `SMTP_PORT`           | No       | `1025`                              | SMTP server port (`1025` for Mailpit)                                                                             |
| `SMTP_SECURE`         | No       | `false`                             | `true` for implicit TLS (`465`), `false` otherwise                                                                |
| `SMTP_USER`           | No       | _(unset)_                           | Optional SMTP username                                                                                            |
| `SMTP_PASS`           | No       | _(unset)_                           | Optional SMTP password                                                                                            |
| `MAIL_FROM`           | No       | `ESN Assembly <no-reply@localhost>` | Default `From` header for transactional emails                                                                    |
| `LOG_LEVEL`           | No       | `info`                              | Pino level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`)                                         |
| `TRUST_PROXY`         | No       | `false`                             | Set to `true` behind a reverse proxy such as Caddy, so rate limits see the real client address                    |
| `STATIC_WEB_DIR`      | No       | _(unset)_                           | Path to built `apps/web/dist` for single-origin production serving                                                |
| `JOBS_ENABLED`        | No       | `true`                              | `true` (uses `pg-boss`) or `false` (in-memory queue for tests)                                                    |

Additional helper variables:

- `SEED_DEV_USERS=true` — allow `pnpm db:seed` to seed dev users even when `NODE_ENV=production`.
- `VITE_API_ORIGIN` — Vite dev proxy target (default `http://localhost:3000`).
- `SMOKE_BASE_URL` / `PLAYWRIGHT_CHROME_PATH` — Playwright M1 smoke test target URL (default `http://localhost:3000`) and optional Chromium binary override.

---

## Verification & Testing

Run the full quality gate from the repository root:

```bash
pnpm check
```

`pnpm check` executes, in order:

1. `pnpm lint` — Biome format & lint check (`biome check .`)
2. `pnpm db:validate` — Prisma schema validation (`prisma validate`)
3. `pnpm typecheck` — Strict TypeScript check across all workspace packages (`pnpm -r typecheck`)
4. `pnpm lint:deps` — Module boundary & circular dependency enforcement (`depcruise --config .dependency-cruiser.cjs apps packages`)
5. `pnpm test` — Unit tests (`@ga-app/shared`, `@ga-app/api` unit + Route-Policy Walker invariant, `@ga-app/web`) and PostgreSQL 18 integration tests (`@ga-app/api` integration + Role × Route Permission Matrix invariant)

Other useful commands:

```bash
pnpm format               # Auto-format files with Biome
pnpm build                # Build @ga-app/shared, @ga-app/api, and @ga-app/web
pnpm test:unit            # Run unit + Route-Policy Walker tests only
pnpm test:integration     # Run API integration + Permission Matrix tests (requires Docker/Testcontainers)
pnpm smoke                # Run Playwright M1 smoke suite against running API + built SPA
```

The browser tests build and start the app themselves:

```bash
pnpm e2e                    # everything
scripts/e2e.sh --grep @m2   # one milestone
scripts/image-smoke.sh <image>   # the container image with the files in deploy/
```

---

## Production Deployment Overview

To install the app for your organisation, follow [`docs/install.md`](./docs/install.md). Your organisation is then responsible for the personal data in it: [`docs/data-protection.md`](./docs/data-protection.md) says what to do.

The production setup is deliberately simple and self-hostable by any ESN National Organisation on a single modest VPS:

- **Single application container** (`node:24-slim`, non-root, parameterized GHCR image defaulting to `ghcr.io/piratepie/ga-app`) running Hono to serve `/api/v1/*`, `/api/v1/sse/*`, `/health`, and the pre-built static React SPA (`STATIC_WEB_DIR`), plus in-process `pg-boss` workers.
- **PostgreSQL 18** for relational data, revocable sessions, full-text search, and `pg-boss` job queues.
- **Persistent volume** (`/data/files`) for uploaded images, thumbnails, and private application attachments (`STORAGE_DRIVER=local`).
- **Caddy** reverse proxy for automatic Let's Encrypt HTTPS, TLS termination, and SSE streaming pass-through.

---

## Contributing & Documentation

- **Questions and ideas**: Ask or share them in [Discussions](https://github.com/Piratepie/GA-app/discussions). You need a free GitHub account, but no technical knowledge.
- **Code of Conduct**: [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) says how we treat each other here, and how to report a problem.
- **Contributor Guide**: Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) for branching conventions, coding standards, architecture rules, accessibility/i18n expectations, and our clean-room EUPL-1.2 policy.
- **Architecture**: [`docs/architecture.md`](./docs/architecture.md)
- **Installing and updating a server**: [`docs/install.md`](./docs/install.md)
- **Data protection and GDPR**, for everybody who runs a copy: [`docs/data-protection.md`](./docs/data-protection.md)
- **Handing over to new maintainers**: [`docs/handover.md`](./docs/handover.md)
- **Decisions and status**: [`docs/HANDOFF.md`](./docs/HANDOFF.md)

---

## Licence

ESN Assembly v2 (`GA-app`) is a clean-room implementation licensed under the **European Union Public Licence v1.2 (`EUPL-1.2`)**. See [`LICENSE`](./LICENSE) for the full licence text. The licence does not cover the ESN name and star, which belong to the Erasmus Student Network.
