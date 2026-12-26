# Contributing

Thank you for helping! You do not have to be a developer: testing the app and telling us what is unclear helps as much as code. [Try it online](./docs/online-demo.md) first.

**Your first change**, in short:

1. [Set up your computer](#1-prerequisites--local-setup), or let a GitHub Codespace do it for you.
2. Read [how the app works](./docs/architecture.md).
3. Make a branch and your change, with a test.
4. Run `pnpm check` and open a pull request. The [checklist](#7-pull-request-checklist) says what we look at.

---

## Questions, Ideas and Bugs

- **A question or an idea**: start a [discussion](https://github.com/Piratepie/GA-app/discussions). For a larger change, do this before you write code.
- **Something is broken, or work that is agreed**: open an [issue](https://github.com/Piratepie/GA-app/issues).
- **A security problem**: [report it privately](https://github.com/Piratepie/GA-app/security/advisories/new), never in a discussion or an issue.
- **Somebody behaves badly**: see [Reporting a problem](./CODE_OF_CONDUCT.md#reporting-a-problem). The [code of conduct](./CODE_OF_CONDUCT.md) applies to everybody who takes part.

---

## 1. Prerequisites & Local Setup

### Requirements

- **Node.js 24 LTS** (`>=24.0.0`)
- **pnpm 10+** (`>=10.0.0`)
- **Docker** & **Docker Compose** (for PostgreSQL 18, Mailpit, Fake CAS, and Testcontainers integration tests)
- **Git 2.36+** (this repository uses the **SHA-256** Git object format)

On Windows, use WSL or Git Bash.

**No wish to install all this?** On GitHub, choose **Code > Codespaces > New with options** and the configuration **GA-app**. It installs everything and fills the database. Then run `pnpm dev`. This is another one than the online demo, which cannot change the code.

### Bootstrap Your Local Environment

```bash
# 1. Install dependencies
pnpm install

# 2. Start PostgreSQL 18 (:5432), Mailpit (:1025 / :8025), and Fake CAS (:8080)
pnpm dev:infra

# 3. Export local development environment variables
export DATABASE_URL="postgresql://assembly:assembly@localhost:5432/assembly"
export SESSION_SECRET="dev-session-secret-change-me-at-least-32-chars"
export STATS_HMAC_SECRET="dev-stats-hmac-secret-change-me-at-least-32-chars"
export CAS_URL="http://localhost:8080"
export APP_ORIGIN="http://localhost:5173"
export AUTH_PROVIDER="dev"
export DEV_AUTH_ENABLED="true"
export BOOTSTRAP_ADMIN="admin"

# 4. Generate Prisma 7 client, apply migrations, and seed dev users/config/templates
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# 5. Start API (:3000) and Web SPA (:5173) in watch mode
pnpm dev
```

The app does not read a `.env` file by itself, so export the variables in each new terminal. [All settings](./docs/environment-variables.md) explains them.

- **Web UI**: `http://localhost:5173`
- **API**: `http://localhost:3000` (`GET /health`, `/api/v1/*`)
- **Mailpit UI**: `http://localhost:8025` (inspect all rendered MJML emails locally)
- **Fake CAS**: `http://localhost:8080` (test full CAS 2/3 login flows with the seeded personas)

**Signing in.** **Development Login** lets you choose a person and works only outside production. **Sign in with ESN Accounts** goes through the fake ESN Accounts, like the real login does. To try the OAuth login too, set `OAUTH_URL=http://localhost:8080/oauth`, `OAUTH_CLIENT_ID=practice-client` and `OAUTH_CLIENT_SECRET=practice-secret`.

| Username          | Who                                                          | From                        |
| ----------------- | ------------------------------------------------------------ | --------------------------- |
| `admin`           | Administrator, in the GA Chairing Team                       | Belgium, ESN International  |
| `dashboard_mgr`   | Dashboard manager, on a national board                       | Netherlands, ESN Amsterdam  |
| `opp_mgr`         | Opportunities manager                                        | Italy, ESN Milano           |
| `scrutineer`      | Scrutineer                                                   | Netherlands, ESN Utrecht    |
| `voter_nl`        | National board, votes for the country in the guided tour     | Netherlands, ESN Groningen  |
| `rep_nl`          | National board, represents the same country without the vote | Netherlands, ESN Maastricht |
| `voter_it`        | National board, votes for the country in the guided tour     | Italy, ESN Bologna          |
| `rep_it`          | National board, represents the same country without the vote | Italy, ESN Torino           |
| `proxy_es`        | National board, votes for the country and holds two proxies  | Spain, ESN Valencia         |
| `rep_es`          | National board, represents the same country without the vote | Spain, ESN Sevilla          |
| `voter_de`        | National board, votes for the country in the online demo     | Germany, ESN Hamburg        |
| `rep_de`          | National board, represents the same country without the vote | Germany, ESN Köln           |
| `voter_fr`        | National board, votes for the country in the online demo     | France, ESN Lyon            |
| `voter_pl`        | National board, votes for the country in the online demo     | Poland, ESN Kraków          |
| `delegate_nl`     | From a local section                                         | Netherlands, ESN Leiden     |
| `delegate_it`     | From a local section                                         | Italy, ESN Roma             |
| `banned_user`     | Banned member                                                | Spain, ESN Madrid           |
| `ga_secretary`    | In the GA Chairing Team, so administrator after signing in   | Belgium, ESN International  |
| `board_member`    | In the International Board: own open calls, the calendar     | Belgium, ESN International  |
| `restricted_user` | Delegate, to test filters by country                         | Germany, ESN Berlin         |

Stop local Docker services when finished:

```bash
pnpm dev:infra:down
```

---

## 2. Git Workflow & Branching Conventions

- **Never commit directly to `main`.** Create a clearly named branch for every change:
  - Features: `feat/<short-name>` (e.g., `feat/speakers-list`)
  - Tests: `test/<short-name>`
  - Documentation: `docs/<short-name>`
  - Bug fixes / chores: `fix/<short-name>`, `chore/<short-name>`
- **Commit style**: Use concise Conventional Commits (`feat(voting): ...`, `fix(auth): ...`, `test(e2e): ...`, `docs: ...`, `chore: ...`). Keep commits scoped and reviewable.
- **Merging to `main`**: Merge verified branches with `git merge --no-ff` so the history of each branch remains visible in Git.
- **Preserve SHA-256 Git format**: Do not re-initialize or convert the repository away from `extensions.objectformat = sha256`.
- **Never commit secrets or local metadata**: Never commit `.env`, `.env.*` (only `.env.example` is allowed), `.agents/` folders, database dumps, local `data/` files, or test artifacts.

---

## 3. Running Verification Checks

Before opening or updating a pull request, run the full verification gate:

```bash
pnpm check
```

`pnpm check:fast` leaves out the tests that need a database and takes about a minute. On a fresh machine, `scripts/check.sh` first installs what is missing and then runs `check:fast`; `scripts/check.sh --all` runs everything, as CI does.

What `pnpm check` runs:

| Command            | Tool                                      | Purpose                                                                                         |
| ------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm lint`        | Biome (`biome check .`)                   | Formatting, import organization, and lint rules                                                 |
| `pnpm db:validate` | Prisma 7 (`prisma validate`)              | Schema syntax & relational integrity                                                            |
| `pnpm typecheck`   | TypeScript (`pnpm -r typecheck`)          | Strict type checking across all workspaces                                                      |
| `pnpm lint:deps`   | `dependency-cruiser`                      | Module boundary & circular dependency enforcement                                               |
| `pnpm lint:docs`   | `scripts/check-docs.mjs`                  | Links, and names of files, code, settings and screens in the documentation that no longer exist |
| `pnpm test`        | Vitest (`test:unit` + `test:integration`) | Unit tests, Route-Policy Walker, PG 18 integration tests, and Role × Route Permission Matrix    |

Additional commands:

```bash
pnpm format            # Apply Biome formatting fixes
pnpm build             # Build @ga-app/shared, @ga-app/api, and @ga-app/web
pnpm test:unit         # Fast unit + Route-Policy Walker tests
pnpm test:integration  # Integration + Permission Matrix (uses Testcontainers PG 18, 4 files at a time)
pnpm smoke             # Quick browser test of the main pages, with an app that already runs
```

### Running the Opaque-Box E2E Suite

`pnpm e2e` builds the app, starts it with the local Docker services and runs all browser tests, about 20 minutes. Pass Playwright arguments through the script, for example `scripts/e2e.sh --grep F25` for one part ([the numbers](./docs/history.md#numbers-of-the-features)) or `--grep @m2` for one milestone; add `SKIP_BUILD=1` to reuse the last build.

Keep Playwright concurrency low on resource-constrained machines (`E2E_WORKERS=1` is the default):

```bash
E2E_WORKERS=1 pnpm --filter e2e typecheck
E2E_WORKERS=1 pnpm --filter e2e lint
E2E_WORKERS=1 pnpm --filter e2e test:m1          # or test:m2 .. test:m6
E2E_WORKERS=1 pnpm --filter e2e test:invariants
E2E_WORKERS=1 pnpm --filter e2e test:a11y
E2E_WORKERS=1 pnpm --filter e2e test:all
```

---

## 4. Architecture & Coding Standards

How to write code, comments and documentation that the next team can read is in the [writing guide](./docs/writing-guide.md).

### Where Everything Is

```text
apps/api/            the API and background jobs: Hono, Prisma, pg-boss
apps/web/            the web app: React, Vite, Tailwind CSS, TanStack Query
packages/shared/     used by both: Zod schemas, permissions, vote maths
packages/test-utils/ helpers for tests
fake-cas/            a fake ESN Accounts to sign in with
e2e/                 browser tests (Playwright)
load-tests/          500 people in a plenary, 100 of them voting (k6)
deploy/              what a server needs: Docker Compose, Caddy, setup and backup scripts
.devcontainer/       GitHub Codespaces: for development, and the online demo in demo/
docs/                see "Find your way" in README.md
compose.dev.yml      PostgreSQL, Mailpit and the fake ESN Accounts, for development
compose.local.yml    the whole app, to try it out
compose.esn-login.yml  the whole app with the real ESN Accounts, to test the login
```

### TypeScript & Biome Rules

- **Strict TypeScript** (`tsconfig.base.json`): `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`, `verbatimModuleSyntax: true`.
- **Zero `any` & zero lint suppressions**: Biome enforces `noExplicitAny: "error"`, `noUnusedImports: "error"`, and `noUnusedVariables: "error"`. Do not add ignore/suppression comments to bypass rules.
- **Formatting (`biome.json`)**: 2-space indentation, 100-character line width, single quotes, semicolons, trailing commas, automatic import organization. Biome also formats Markdown (`.md`) files, so run `pnpm format` (and verify with `pnpm lint`) after editing documentation.

### Vertical Feature Slices & Module Boundaries

Backend features under `apps/api/src/features/<feature>/` follow a strict vertical slice layout (see `apps/api/src/features/_example/`):

- `routes.ts` — Hono `@hono/zod-openapi` route definitions using `defineRoute(...)` (never imports `core/db` directly)
- `service.ts` — Business rules, domain validation, orchestration, event publishing
- `repository.ts` — Prisma / raw SQL persistence queries

Enforced automatically by `.dependency-cruiser.cjs` (`pnpm lint:deps`):

1. `no-circular`: No circular dependencies across `apps/` or `packages/`.
2. `no-api-cross-feature-imports`: API feature slices may only import from `core/` or `@ga-app/shared`, never another feature slice.
3. `no-api-feature-routes-direct-prisma`: `features/*/routes.ts` must go through service/repository, never import `core/db/`.
4. `feature-routes-must-use-permissions`: Every `features/*/routes.ts` **must** import permission policies from `core/permissions/`.
5. `no-web-cross-feature-internals`: Web features may only import another feature's public `index.ts(x)` or shared `lib/`.
6. `no-web-runtime-import-from-api`: `apps/web` may only import TypeScript types (`import type`) from `apps/api`, never runtime code.
7. `no-shared-importing-apps-or-test-utils`: `packages/shared` must remain a pure leaf package.
8. `no-api-production-importing-test-utils`: Production API code may never import `packages/test-utils`.

### Mandatory Explicit Route Policies & Module Toggles

- **Every API route** must be registered via `defineRoute({ ..., policy, module? })` from `apps/api/src/core/permissions/`.
- The policies are in `core/permissions/middleware.ts`:
  - `publicRoute`, `requireAuth`, `requireAdmin`, `requireNotBanned` and `requireGuestCode`
  - `requirePermission(...)` for a [permission](./docs/architecture.md#permissions), and `requireSessionPermission(...)` for a permission in one vote
  - `requireOpportunityEditor()` for the managers of one opportunity
- A feature that can be switched off passes `module: '<key>'` to `defineRoute(...)`. When it is off, the API answers `404 MODULE_DISABLED`. The keys are in `core/modules/registry.ts`.
- **Canonical Error Envelope**: All non-2xx API responses must return `{ "error": { "code": "...", "message": "...", "details"?: ... } }` via helpers in `apps/api/src/core/errors.ts`.

### The Rules That Tests Guard

Eight rules hold for every change, such as "one person, one vote" and "secret means secret". They are in [Decisions and status](./docs/HANDOFF.md#the-8-rules-every-change-must-keep).

---

## 5. UI/UX, Accessibility & Localization Standards

- **Mobile-first UI**: Build components with `shadcn/ui` (`@base-ui/react`) and Tailwind CSS v4. Every screen must work cleanly on mobile (`390×844`) and desktop (`1280×800`), plus `1920×1080` for Live Wall Projector Mode.
- **WCAG 2.1 AA**: Zero critical or serious `@axe-core/playwright` violations (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`). Ensure proper landmarks, form labels, focus management, keyboard navigation, and color contrast.
- **Zero third-party browser requests**: Never load external fonts, scripts, stylesheets, images, or analytics from third-party origins. Typography uses self-hosted `@fontsource/lato` and `@fontsource/oswald`.
- **Localization (`i18next`)**: Never hardcode user-facing English copy inside React components when adding new screens; add keys to `apps/web/src/locales/en/translation.json` and render through `useTranslation()` so National Organisations can translate the UI cleanly.

---

## 6. Clean-Room EUPL-1.2 Contribution Policy

This app is licensed under the **European Union Public Licence v1.2 (`EUPL-1.2`)**.

The code of `Piratepie/esn-assembly`, another app for assemblies, is licensed under **CC BY-NC-SA 4.0**, which is incompatible with EUPL-1.2. Therefore:

- **NEVER** copy source code, stylesheets, templates, or SVG artwork from `esn-assembly` into `GA-app`.
- All code, email templates, and SVG assets (including badge illustrations) contributed to `GA-app` must be **100% original clean-room implementations** authored under EUPL-1.2 (or rely on EUPL-1.2-compatible open-source dependencies declared in `package.json`).
- By submitting a pull request, you confirm that your contribution is your original work and may be distributed under `EUPL-1.2`.

---

## 7. Pull Request Checklist

Before requesting review, confirm every item:

- [ ] Branch created from up-to-date `main` using the naming convention (`feat/*`, `fix/*`, `test/*`, `docs/*`, `chore/*`).
- [ ] `pnpm check` passes locally with zero errors (`lint`, `db:validate`, `typecheck`, `lint:deps`, `test`).
- [ ] `pnpm build` succeeds cleanly.
- [ ] New API routes use `defineRoute(...)` with explicit permission policy, canonical error envelope, and updated Permission Matrix coverage.
- [ ] Behavioral unit/integration tests added for new logic and edge cases (no skipped or dummy tests).
- [ ] UI changes verified on mobile & desktop with zero `@axe-core/playwright` critical/serious violations, zero third-party network requests, and `i18next` translation keys added.
- [ ] The documentation still tells the truth: `docs/HANDOFF.md` for a new feature or decision, `docs/environment-variables.md` for a new setting, `README.md` only when the app can do something new.
- [ ] No `.env`, secrets, `.agents/`, or `esn-assembly` code/assets included (`git diff --check` is clean).

---

## 8. Ethical AI Usage and Contributions

You may use AI tools to contribute here. This project does so itself, and most of it was made that way.

### How this project uses AI

- **Making the app:** AI agents (Claude Code) wrote most of the code, tests and documentation, on the instructions of a maintainer. Commits made with AI name the tool in a `Co-Authored-By` line. A maintainer decides what is built and what is merged.
- **The app itself uses no AI.** It has no AI features and sends no data to an AI service. Do you want to propose such a feature? Start a [discussion](https://github.com/Piratepie/GA-app/discussions) before you build anything.

### If you use AI

1. **You are responsible.** Read, understand and test what you submit, as if you wrote it yourself. If you direct an agent, read its work before you ask somebody else to. "The AI wrote it" is not an answer to a review question.
2. **Say so.** Name the tool and what you used it for in the pull request. You can also add a line such as `Assisted-by: <tool>` to the commit. You do not have to mention spelling, translation or autocomplete of a few words. Nobody is treated differently for using AI, or for not using it.
3. **Keep private things out of AI tools.** Never give them personal data, voter lists, votes or results that are not public, applications, backups or passwords. Agree with a maintainer before you give them a security problem that is not public yet. Use the made-up data of `pnpm db:seed`.
4. **Respect the work of others.** You need the right to submit the result under EUPL-1.2. Do not ask a tool to copy or rewrite code, text or images with another licence, and never give it the `esn-assembly` code as an example. If the result looks like somebody else's work, leave it out.
5. **Respect people's time.** Keep a pull request small enough for one person to review. Check that a bug is real before you report it. Do not let a bot post here by itself without agreeing that with a maintainer.
6. **Talk to people as yourself.** AI may help you with English, but the questions, opinions and answers are yours.
7. **Look for bias.** AI often assumes a gender, a nationality or a way of using a screen. Check texts, examples and images for that.
8. **Use it when it helps.** It costs energy and somebody's time to check. Small tasks are often a good way to learn the code yourself.

### Voting, login, permissions and the database

A mistake here can reveal a secret vote or change a result. So for AI-written changes to these parts:

- a **person** reviews them before they are merged. A review by an AI can help, but does not count as this one;
- explain in the pull request why a secret vote stays secret and every vote still counts once, if the change comes near that;
- never let a tool change or remove a test only to make it pass.

Maintainers may close a contribution that does not follow these rules, and will say why. An AI does not decide whether a contribution is accepted, or how a report about somebody's behaviour is handled.

AI agents also follow [AGENTS.md](./AGENTS.md). We took ideas for this section from the policies of [LLVM](https://llvm.org/docs/AIToolPolicy.html), [Fedora](https://docs.fedoraproject.org/en-US/council/policy/ai-contribution-policy/) and the [Linux kernel](https://docs.kernel.org/process/coding-assistants.html).
