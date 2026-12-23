# ESN Assembly v2 (`GA-app`) — Persistent Goals, Architecture & Agent Handoff

> **Purpose**: Single source of truth persisted inside the Git repository so any engineer or AI agent — locally in the development VM or from a fresh GitHub clone — can immediately understand all locked-in goals, user decisions, architectural invariants, current milestone status, and exact next steps without re-interviewing the user or redoing completed work.

**Last updated**: `2026-12-22`

---

## 1. Project Goals & Locked `/grill-me` Decisions

ESN Assembly v2 (`GA-app`) is a **clean-room, open-source (EUPL-1.2) rebuild** of the ESN General Assembly web platform achieving **full v1 parity plus in-app statutory voting**, deployed as **one self-hosted instance per National Organisation (NO)** (no multi-tenant `tenant_id`).

All 6 architectural and product decisions from the initial `/grill-me` alignment are **final and locked in**:

### Decision 1 — Scope & Vertical Phasing

- Deliver full v1 parity + in-app voting across 6 vertical milestones (`M1` → `M6`) plus an independent opaque-box E2E suite (`E2E`) and final adversarial hardening (`Final`):
  `Auth/Config (M1) → Voting/Guest/QR (M2) → Live Wall/Projector (M3) → Topics/Opportunities (M4) → Dashboard/Profile/Badges/Stats (M5) → Packaging/CI/Load-Test/Docs (M6) → Final E2E & Hardening`.
- **Explicitly included in this build**:
  - Rotating-QR `ROLL_CALL` self check-in (informational attendance tracking only; does **not** hard-gate voting).
  - Optional `"voting is open"` email notification (`notify-voting-open`, plain notification with **no** personal link or secret token).
  - v1 `IMMEDIATE` (in-room keyboard show-of-hands) voting mode, secured behind `requireSessionManager`.
  - v1 Badges (19 built-in badges with original clean-room EUPL-1.2 SVGs + custom badge CRUD + all 7 automatic award triggers) and Pseudonymised Engagement Statistics.
- **Explicitly deferred (out of scope for v2.0)**:
  - S3 object storage driver (build `StorageAdapter` abstraction with `LocalStorageAdapter` first).
  - `deploy/migrations-from-v1/` legacy data migration scripts.
  - Outbound email bounce webhooks.

### Decision 2 — Authentication Protocol

- Implement **CAS 2/3 (`CasProvider` using `/serviceValidate` or `/p3/serviceValidate`)** + **`DevProvider`** (strictly hard-blocked when `NODE_ENV=production` by `assertSafeProductionConfig()` in `apps/api/src/env.ts`) + a containerized **`fake-cas`** server (`./fake-cas`, port `8080`) for local development and E2E testing behind `AuthProvider`.
- Since December 2026 also **OAuth 2.0 with PKCE**, next to CAS and off until an installation has its own client ID and secret. See [oauth-login.md](./oauth-login.md).
- Server-side revocable PostgreSQL sessions (`sessions` table, SHA-256 hashed token) delivered via the `ga_session` cookie (`HttpOnly; SameSite=Lax; Path=/`; `Secure` in production or when `APP_ORIGIN` is `https://`), with a 7-day sliding TTL (`SESSION_TTL_DAYS`) and **live DB permission loading on every request** (zero stale JWT/cache windows).

### Decision 3 — Statutory Voting Math & Ballot Rules

- **Ballot model**: Single-choice (+ implicit `Abstain`) ballots only. Integer voter seat weights (`1..999_999`).
- **Exact BigInt fraction arithmetic** (`packages/shared/src/voting/`): zero floating-point threshold comparisons.
- **Configurable defaults per NO/session** (`{ excludeAbstentions: true, simpleStrict: true, twoThirdsInclusive: false }`):
  - Abstentions excluded from valid denominator by default: `W_valid = W_cast - W_abstain`.
  - `SIMPLE` majority: `> 50%` (`2n * W_top > W_valid`).
  - `TWO_THIRDS` qualified majority: `> 2/3` (`3n * W_top > 2n * W_valid`). _Changed on 2026-12-22 from `>= 2/3`: ESN Statutes 33.2(c) require "more than two-thirds (2/3) of the votes cast", and v1 behaves the same way. To reverse it, set `twoThirdsInclusive` back to `true` in `DEFAULT_VOTING_RULES`; organisations can also change it in Configurations or per session._
  - `RELATIVE` plurality: strict unique leader (`W_top > 0n`, ties yield no winner).
- **Roll call QR**: Attendance tracking only (informational for scrutineers; never hard-gates casting a ballot).

### Decision 4 — Repository, Git Format, Licence & Container Registry

- **Clean-room target repository**: `Piratepie/GA-app` (local VM path `/home/antigravity/Piratepie/GA-app`). Legacy `Piratepie/esn-assembly` (`/home/antigravity/Piratepie/esn-assembly`, licensed CC BY-NC-SA 4.0) is **strictly read-only** — never copy source code or SVG artwork verbatim.
- **Git object format**: Keep **SHA-256** (`extensions.objectformat = sha256`) intact — never recreate or downgrade the repo to SHA-1.
- **Licence**: **EUPL-1.2** (`LICENSE` and all workspace `package.json` manifests).
- **Container image**: Parameterized GHCR path defaulting to `ghcr.io/piratepie/ga-app`.

### Decision 5 — Stack Close-Calls & Spec Tension Defaults

- **ORM & Database**: **PostgreSQL 18** + **Prisma 7** (`prisma@7.10.1` + `@prisma/adapter-pg`, pure TS client, versioned SQL migrations covering all 37 normalized relational tables). Raw SQL inside a PostgreSQL transaction is used for atomic vote submission (`UPDATE voting_tickets ... WHERE voted_at IS NULL` + `UPDATE voting_results SET total_weight = total_weight + $weight`).
- **Localization**: **English (`en`)** initial locale + `i18next` JSON scaffolding (`apps/web/src/locales/en/translation.json`) ready for additional NO translations.
- **Media thumbnails**: Synchronous inline `sharp` 600×600 max-fit thumbnail generation on image upload.
- **Email templates (all 8 DB-stored per-locale MJML + Handlebars keys)**:
  1. `notify-new-question`
  2. `notify-new-answer`
  3. `notify-application-approved`
  4. `notify-application-rejected`
  5. `notify-voting-open` _(optional, plain notification — zero personal link/token)_
  6. `notify-new-communication`
  7. `notify-upcoming-deadline`
  8. `notify-guest-voting-code` _(optional)_
- **Anonymous live messages**: Store internal `author_user_id` on anonymous `LIVE` messages so admins can execute atomic `delete-and-ban`; **strictly strip** `authorUserId` from all REST responses, SSE payloads, and DOM output for non-admin attendees (and never leak identity to attendees).

### Decision 6 — UI/UX & Accessibility

- Mobile-first React 19 + Vite SPA built with `shadcn/ui` (`@base-ui/react`) + Tailwind CSS v4.
- **WCAG 2.1 AA compliance** (`0` critical/serious `@axe-core/playwright` violations).
- **Zero third-party browser network requests** (EU privacy): fonts are self-hosted via `@fontsource/lato` and `@fontsource/oswald` (Poppins until 2026-12-23), ESN branding defaults applied locally, no external CDNs/fonts/analytics. Two exceptions since 2026-12-23, and both only after somebody chooses it. People who switch on phone notifications get them through the push service of their browser (Google, Apple, Mozilla or Microsoft). The player of the live stream (YouTube without cookies, or Vimeo) loads after somebody presses "Watch here".

---

## 2. Architectural Invariants & Operational Constraints

### The 8 Mandatory CI Invariants (CODEOWNERS-Guarded)

Every pull request and milestone gate must preserve all 8 invariants:

1. **Route Policy Walker** (`apps/api/tests/invariants/route-policy-walker.test.ts`): 100% of registered `/health` and `/api/*` Hono routes must declare an explicit policy middleware via `defineRoute({ policy: ... })` (`publicRoute`, `requireAuth`, `requireAdmin`, `requireDashboardManager`, `requireOpportunitiesManager`, `requireSessionManager`, `requireNotBanned`, `requireGuestCode`). Zero unprotected routes.
2. **Permission Matrix** (`apps/api/tests/invariants/permission-matrix.test.ts`): Role × Route integration matrix proves forbidden actors receive `401`/`403` (prevents v1 Bugs #1, #2, #18, #19).
3. **One Person, One Vote**: 50 concurrent vote `POST`s for the same ticket → exactly `1` succeeds (`200`) and `49` fail (`409`), totals increment exactly once; retrying with the same `idempotencyKey` returns a `200` receipt with `0` extra increment.
4. **Secret Means Secret**: `voting_results` contains strictly 4 columns (`session_id`, `ballot_id`, `option_id`, `total_weight`, composite PK `("ballot_id", "option_id")`) with **zero** `user_id`, `ticket_id`, or timestamp columns; `0` rows in `voting_public_choices` for `FORM_SECRET` sessions; application/HTTP logs emit zero ballot choices on vote submission.
5. **Weights Add Up**: `fast-check` property tests prove exact BigInt fraction arithmetic in `packages/shared/src/voting/` across arbitrary weights, ties, zero valid votes (`W_valid = 0`), and all rule presets.
6. **Ticket Reassignment Safe**: Used tickets cannot be reassigned (`409`); reassigned tickets are immediately unusable by the old holder (`403`); an immutable `ticket_holder_changes` audit row is recorded; secret tokens are never exposed.
7. **Closed Means Closed**: Request-time `willCloseAt` checks block new questions, live messages (signed & anonymous), and applications immediately past deadline even before the 1-minute `pg-boss` sweep; `POST .../open` clears a past `willCloseAt`.
8. **Banned & Roles Enforced + Zero Anonymous Leak**: Banned users cannot post questions, live messages (signed or anonymous), upvotes, or claps — while retaining read access and statutory voting seat access. Role-restricted topics block non-matching ESN roles. Anonymous live messages never expose `authorUserId` to non-admins.

### Engineering & Environment Guardrails

- **Clean-room EUPL-1.2 rule**: Never copy code, templates, or SVGs from legacy CC BY-NC-SA 4.0 `esn-assembly`.
- **Single-instance-per-NO tenancy**: No `tenant_id`; singleton `AppConfiguration` row (`id = 1`).
- **Node.js 24 LTS**: Required (`>=24.0.0`, `pnpm >=10.0.0`). In the dev VM, activate with `source /opt/nvm/nvm.sh && nvm use 24`. Production containers use `node:24-slim`.
- **VM Concurrency Cap**: The development VM has 2 vCPUs / 7.8 GiB RAM. Keep `E2E_WORKERS=1` (Playwright default) and `maxWorkers: 1` (Vitest integration config) to prevent OOM or Docker contention.
- **Git Branching Discipline**:
  - Never commit milestone or feature work directly to `main`.
  - Develop on dedicated branches (`docs/*`, `test/*`, `feat/*`), commit cleanly, push to `origin`, verify all gates, and merge into `main` with `git merge --no-ff` to preserve visible branch history.
  - Never commit `.agents/`, `.env`, `.env.*` (except `.env.example`), build artifacts, or secrets. Keep `extensions.objectformat = sha256`.

---

## 3. Full Milestone & E2E Roadmap (Features `#1`–`#32`)

| Track / Milestone                                                               | Branch                             | Features                   | Concrete Acceptance Criteria                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Status                                                                  |
| ------------------------------------------------------------------------------- | ---------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **M1 — Foundation, Auth, Core Platform & Configurations**                       | `main` (`68089c3`)                 | `#1`–`#12`                 | Monorepo, Node 24, complete 37-table Prisma 7 schema + `0001_init` migration + seed, CAS 2/3 + DevProvider (prod-blocked) + `fake-cas`, revocable PG sessions, live DB permissions, ESN role map, public/admin config, 8 MJML email templates, module registry (`MODULE_TOGGLE_MAP` / `requireModuleEnabled`), `LocalStorageAdapter` + inline `sharp`, Categories/Events CRUD + 409 guard, SSE `RealtimeHub`, `pg-boss`, Invariants #1 & #2, mobile-first React 19 SPA, Playwright M1 smoke + WCAG 2.1 AA + 0 3P requests.                                                                                            | **DONE** (`main@68089c3`: 85/85 unit/int/inv + 6/6 smoke + CLEAN audit) |
| **Docs — Handoff, README & Contributing**                                       | `docs/handoff-readme-contributing` | Repo docs                  | Accurate, codebase-verified `docs/HANDOFF.md`, `README.md`, `CONTRIBUTING.md`; `biome check .` (`pnpm lint`) and `git diff --check` clean; pushed to `origin` and merged `--no-ff` into `main`.                                                                                                                                                                                                                                                                                                                                                                                                                       | **DONE**                                                                |
| **E2E Track — Independent Opaque-Box Suite (Phases A & B)**                     | `test/e2e-phase-b` (`08fda6f`)     | All `#1`–`#32` (Tiers 1–4) | Phase A (`TEST_INFRA.md` design) complete. Phase B: 98 opaque-box Playwright/API spec files (`tier1/`–`tier4/`, 404 tests) in `e2e/` with zero internal imports, zero skips, `typecheck` + `lint` clean, 117/117 `@m1` green, parallel verification wave complete → `TEST_READY.md` → `--no-ff` merge to `main`.                                                                                                                                                                                                                                                                                                      | **DONE** (102 specs / 405 tests; `117/117` `@m1` green)                 |
| **M2 — In-App Voting (`FORM_SECRET`, `FORM_PUBLIC`, `IMMEDIATE`, `ROLL_CALL`)** | `feat/m2-voting`                   | `#13`–`#22`                | Session lifecycle & types, unlimited ballots/options, voter roll + integer weights + proxies + ExcelJS `.xlsx`/`.csv`, start/extend/stop/early-end + scrutineer SSE + optional `notify-voting-open`, live ticket reassignment + immutable audit trail, 128-bit CSPRNG SHA-256 guest codes/QR + rate limits, atomic secret/public idempotent vote tx, exact BigInt results + Recharts + ExcelJS exports, `IMMEDIATE` voting behind `requireSessionManager`, 30s rotating-QR `ROLL_CALL`. Passes Invariants #3–#6 + all `@m2` E2E tests. Includes carryover fix **`ITER3-LOW-1`**.                                      | **DONE**                                                                |
| **M3 — Live Wall & Projector Mode**                                             | `feat/m3-live-wall`                | `#23`–`#24`                | `LIVE` topics (start closed), `mustBeSigned`, `appreciations`, `shouldBeLiveAt`, 2-column wall, `< 1s` SSE delivery, signed & anonymous-to-attendees (internal `authorUserId` strictly stripped in REST/SSE/DOM), upvotes, mark/undo complete, delete & atomic `delete-and-ban`, full-screen high-contrast Projector Mode + scannable QR. Passes Invariants #7–#8 + all `@m3` E2E tests.                                                                                                                                                                                                                              | **DONE**                                                                |
| **M4 — Standard Q&A Topics & Opportunities / Applications**                     | `feat/m4-topics-opportunities`     | `#25`–`#28`                | `STANDARD` topics CRUD, Tiptap HTML, public attachments, PostgreSQL `tsvector` FTS + pagination, bidirectional `related_topics`, `pg-boss` auto-close (`willCloseAt`), `open` clears past `willCloseAt`, Q&A `.xlsx` export, Questions/Answers/Upvotes/Claps/Drafts (365d TTL), Opportunities CRUD + per-opportunity managers, Applications (1/user `UNIQUE`, private attachments auth, non-manager isolation, resubmit rejected, approve/reject + MJML emails, `POST /topics/from-application` server-side `APPROVED` guard). Passes all `@m4` E2E tests.                                                            | **DONE**                                                                |
| **M5 — Dashboard, Profile, Badges & Engagement Statistics**                     | `feat/m5-dashboard-profile`        | `#29`–`#31`                | Dashboard (Comms, Deadlines allowing past edits, Useful Links atomic reorder, Pending Votes banner, scheduled `notify-new-communication` & `notify-upcoming-deadline`), Profile (ESN origin dedup), 19 built-in badges (original EUPL-1.2 SVGs) + custom badge CRUD + award/revoke + owner-only `firstSeenAt` celebration modal + all 7 auto-triggers (`RISING_STAR`, `FIRST_QUESTION`, `QUESTIONS_MASTER`, `FIRST_DANCE`, `NEWCOMER`, `LOVE_GIVER`, `CHEERGIVER`), HMAC-SHA256 Engagement Statistics + Recharts + daily `pg-boss` retention cleanup (sessions, 365d drafts, 3y1m stats). Passes all `@m5` E2E tests. | **DONE**                                                                |
| **M6 — Packaging, Self-Host Deploy, CI/CD, Docs & Load Test**                   | `feat/m6-packaging-ci`             | `#32`                      | Multi-arch non-root Dockerfile (`node:24-slim`), `deploy/` (`docker-compose.yml`, `Caddyfile`, `.env.example`, `setup.sh`, parameterized `ghcr.io/piratepie/ga-app`), `.devcontainer/`, GitHub Actions CI + Dependabot + CODEOWNERS, `load-tests/` `k6` script (1,000 voters + 1,000 SSE), final `AGENTS.md`/`CLAUDE.md`/`docs/`. Passes all `@m6` E2E tests.                                                                                                                                                                                                                                                         | **DONE**                                                                |
| **Final Milestone — E2E Tiers 1–4 + Tier 5 Adversarial Hardening**              | `test/final-e2e-hardening`         | Full system                | Phase 1: 100% pass across opaque-box E2E Tiers 1 → 2 → 3 → 4 (`pnpm --filter e2e test:all`, 0 skips, 0 axe violations, 0 3P requests). Phase 2: Tier 5 white-box adversarial security, concurrency, and boundary hardening loop.                                                                                                                                                                                                                                                                                                                                                                                      | **DONE**                                                                |

### Complete Feature Number Index (`#1`–`#32`)

- **M1**: `#1` CAS 2/3 Auth, `#2` Dev Login + Fake CAS, `#3` Bootstrap Admin & Login Restrictions, `#4` Session Management & Live Permissions, `#5` ESN Accounts Role Mapping, `#6` Public App Configuration, `#7` Admin Config & Global Roles, `#8` Editable MJML Email Templates (8 keys), `#9` Module Registry & Feature Toggles, `#10` Media & Attachments (`local` + inline `sharp`), `#11` Categories & Events CRUD, `#12` Realtime SSE Hub & `pg-boss` Infrastructure.
- **M2**: `#13` Voting Session Lifecycle & Types, `#14` Ballots & Options Management, `#15` Voter Roll / Weights / Proxies / ExcelJS, `#16` Start / Scrutineer SSE / Extend / Stop / Early End / Open Email, `#17` Live Ticket Reassignment & Audit Trail, `#18` Guest One-Time 128-bit Code / QR, `#19` Atomic Secret Idempotent Ballot Submission, `#20` Exact-Fraction Results / Publication / ExcelJS Exports, `#21` `IMMEDIATE` Voting, `#22` `ROLL_CALL` & 30s Rotating-QR Check-In.
- **M3**: `#23` Live Topics & Real-Time Messages (SSE `< 1s`), `#24` Live Wall Projector Mode & QR.
- **M4**: `#25` Standard Q&A Topics / FTS / Lifecycle / Export, `#26` Questions / Answers / Upvotes / Claps / Drafts, `#27` Opportunities CRUD & Lifecycle, `#28` Applications / Private Files / Review / Promote to Topic.
- **M5**: `#29` Dashboard (Comms, Deadlines, Links, Pending Votes), `#30` Profile & Badges (19 Built-In + Custom + 7 Auto-Triggers), `#31` Pseudonymised Engagement Statistics & Retention Cleanup.
- **M6**: `#32` Packaging, Self-Host Deploy, CI/CD, Docs & `k6` Load Test.

---

## 4. Live Status Checklist & Open Carryover Items

- [x] **M1 — Foundation, Schema, Auth, Core Platform & Configurations**
  - Merged & pushed on `origin/main` at commit `68089c3` (commits `7b8ae51`, `7520088`, `68089c3`).
  - Verified: `85/85` unit/integration/invariant tests passing, `6/6` Playwright M1 smoke tests passing (`0` critical/serious WCAG 2.1 AA axe violations, `0` third-party browser requests), `dependency-cruiser` 0 violations, Biome 0 errors, CLEAN forensic audit.
- [x] **Docs — `docs/HANDOFF.md`, `README.md`, `CONTRIBUTING.md`**
- [x] **E2E Phase B — Opaque-Box Playwright/API Suite**
  - 136 spec files / 459 tests in `e2e/`. Run them with `pnpm e2e` (builds, starts the app, runs everything) or `scripts/e2e.sh --grep @m2`.
- [x] **CI** — `.github/workflows/ci.yml` runs `pnpm check` and the E2E suite on every pull request. Moved forward from M6.
- [x] **M2 — In-App Voting**
  - API in `apps/api/src/features/voting/`, screens in `apps/web/src/features/voting/`, invariants #3, #4 and #6 in `apps/api/tests/integration/voting.integration.test.ts`.
  - Choices worth knowing:
    - `ENDED` and `OPEN` are computed from the server clock on each request; there is no job that closes a session.
    - Every ballot has a hidden "abstain" option in the database, so abstentions are counted like any other option.
    - Nobody can read results while voting is open, administrators included.
    - Creating and deleting sessions are permissions of their own; assigned scrutineers can do everything else in their session.
    - The majority rules are copied into the session when voting starts. Changing the defaults later never changes an old result.
    - A ban does not take away a statutory vote.
    - Guest codes are stored as a hash and shown once. Only wrong codes count towards the rate limit, so guests who share the venue's network do not lock each other out.
  - Results are shown as bars, not as Recharts diagrams. The Excel file has the same numbers.
- [x] **M3 — Live Wall & Projector Mode** and **M4 — Standard Q&A Topics & Opportunities**
  - API in `features/topics` and `features/opportunities`, tests in `topics.integration.test.ts` and `opportunities.integration.test.ts`.
  - Choices worth knowing:
    - A deadline is checked on each request. The job that closes topics and opportunities only updates what is stored.
    - Search is PostgreSQL full-text search with English word forms (migration `0002_english_search`).
    - The app never shows who wrote an anonymous message, not even to administrators. They can ban the author without seeing the name, although a new name on the list of banned users can give it away.
    - Promoting an application to a topic makes public copies of its files. The originals stay private.
    - Additional managers of one opportunity can edit it and review applications, but cannot appoint managers or delete it.
- [x] **M5 — Dashboard, Profile, Badges & Statistics**
  - API in `features/{dashboard,badges,users,statistics}`, charts in `apps/web/src/components/statistics`.
  - Choices worth knowing:
    - Notification e-mails for announcements and deadlines go out once, by a job that looks every minute.
    - The 20 badge images in `apps/web/public/badges` were drawn for this project.
    - Statistics count people through a keyed hash. Changing `STATS_HMAC_SECRET` makes everyone count as new.
    - The nightly clean-up also deletes private files that nobody has used in an application for a week.
- [x] **M6 — Packaging, Self-Host Deploy, CI/CD, Docs & Load Test**
  - `Dockerfile`, `deploy/`, `load-tests/`, `.devcontainer/`, `.github/dependabot.yml` and the docs next to this file. `scripts/image-smoke.sh` runs the image with the files in `deploy/`, including a backup and a restart.
  - Choices worth knowing:
    - The app creates its settings, badges and e-mail templates itself at each start and never overwrites changes. `pnpm db:seed` only adds test users on top.
    - Run one app container: live updates and rate limits are in memory.
    - CI publishes `ghcr.io/piratepie/ga-app` as `edge` after a push to `main`, and as `2.1.0` and `latest` after a release with the tag `v2.1.0`. Installations use `latest`, so nothing can be installed from GitHub before the first release. The first time, set the package to public in GitHub so that others can install it.
  - Load test on 2026-12-22, everything on one machine with 4 cores: 1,000 open live connections and 1,000 voters in 30 seconds. All votes counted once, 95% of the requests within 25 ms.
- [x] **Final hardening**
  - All 413 browser tests and everything in `pnpm check` passed on 2026-12-22.
  - Added: a Content-Security-Policy that only allows our own server, refusal of changes sent from other websites (`core/web-security.ts`), and cache headers for the web app.
  - Zod runs with `jitless` in the browser because of that policy (`apps/web/src/lib/zod.ts`).
- [x] **After the milestones**
  - Personal data (**Configurations > Privacy**): old personal data is deleted every night, 12 months after the opportunity, vote or assembly by default, and the IP addresses of voters after 3 months. Administrators are told 30 days before the first time and can postpone it. See "Old personal data" in `docs/architecture.md`. "Remove a member's data" keeps their posts and votes under a former member without a name. Accounts without a login for three years are removed 30 days after an e-mail, and everybody can download their own data on their profile page. E-mails already queued are not covered; pg-boss removes those itself.
  - A show of hands can be written down per seat. The totals are then derived from the seats (`voting_public_choices`).
  - Filters of the lists live in the address bar (`useUrlFilter`) and fold away on phones (`FilterPanel`).
  - `useUnsavedGuard` warns before somebody leaves a form or a count with unsaved work. It covers links, the back button and closing the tab.
- [x] **Permission roles**
  - Permissions that administrators combine into roles, for the whole app or for one vote. See [architecture.md](./architecture.md#permissions).
  - Choices worth knowing:
    - The ready-made International Board role has no access to votes, and the Audit Commission can look but not change. Both can be edited in the app.
    - Nobody has a ready-made role until an administrator adds members.
    - The older lists of dashboard and opportunities managers still work and give the same permissions.
    - A ban takes away what somebody has through roles.
    - Only people with every permission in a vote can change its scrutineers and helpers.
- [x] **Quorum check**
  - Rules per vote, from the ESN Statutes of July 2026: more than half of the votes (33.6 with 38.5, the default), more than half of the members to amend the Statutes or Internal Rules (70.3, 71.1), four fifths of the members to dissolve (73.2), or none for a second meeting.
  - A proxy counts as present, because a check-in marks every seat somebody holds.
- [x] **Live agenda**
  - Everybody sees the current item and the speakers' list, delegates ask for the floor on their phone, and `/agenda/projector` shows it all on the big screen. See [architecture.md](./architecture.md#agenda).
  - Rules, from the ESN Statutes of July 2026 and the Internal Rules: first come, first served, and the chair can close the list (38.12); procedural proposals suspend it (38.11), and somebody who was named may respond first (art. 3.6). The chair can set a speaking time (art. 3.5).
  - The app orders the list, but the chair can give the floor to anybody on it.
- [x] **Procedural proposals (points of order)**
  - Delegates make them on their phone, others object, and the chair takes them up one by one. See [architecture.md](./architecture.md#agenda).
  - Choices worth knowing:
    - Making one and objecting need the permission `agenda.propose` (Statutes 34.4). The ready-made role **Right to propose** gives it to national boards, the International Board and the chairing team. **Other delegates have to be added to that role by name before the assembly.** The chair can also enter a proposal for somebody.
    - Without objections the chair can adopt it at once. The Statutes say so for closing the list (38.12) and for a secret vote (38.6); the app does the same for holding a vote and changing the agenda.
    - Excluding somebody always takes a secret vote with two thirds (34.5, 38.6). Only National Organisations may propose it; the app does not check that, the chair does.
    - The majorities are settings under **Configurations > Assembly Rules**.
    - Adopting "close the speakers' list" closes it. For the other kinds the chair does what was decided.
- [x] **"Now" page**
  - `/now` is the page to keep open during a plenary: the current item, every open vote and the speakers' list. People vote on the page itself, and see the result there when it is published. Switching off the agenda in Configurations hides it. See [architecture.md](./architecture.md#agenda).
  - It follows the event whose agenda changed last, or the one in `?event=`.
- [x] **Proposals and amendments**
  - National Organisations and the International Board submit them before the deadline, the GA team checks and publishes them, and everybody sees which words change. A published proposal can go on the agenda and to a vote with the right majority and quorum. See [architecture.md](./architecture.md#proposals).
  - Deadlines and majorities are settings under **Configurations > Assembly Rules**. The defaults are in `packages/shared/src/schemas/ga-rules.ts`, from the ESN Statutes of July 2026 (70 to 72 and 33.5).
  - Not built: transitional procedures (70.6). The team can enter one itself after the deadline.
- [x] **Draft minutes**
  - The chair downloads them from the agenda as Markdown, because ESN works in Google Docs, or for Word. They have the form of the minutes of July 2026. What only people can write is a note between brackets. See [architecture.md](./architecture.md#draft-minutes).
  - From the ESN Statutes of July 2026: a record of all decisions, signatures, and 30 days to send them (40.1, a setting); technical problems that disturbed a vote (37.3); who voted what in a public vote (38.9).
  - The last day is the last day with a planned time on the agenda, or else the first day of the event.
- [x] **Automatic badges**
  - The app gives 25 of the 35 built-in badges by itself. Members see on their profile how to earn each one, and **Configurations > Badges** has the goals. See [architecture.md](./architecture.md#badges).
  - Choices worth knowing:
    - Nothing is given for taking part in a vote, for anonymous messages or for applying, because the team can see who has a badge.
    - Seats ticked off by hand in a roll call count once the list is published. Checking in with the QR code counts at once.
    - Questions on the live wall do not count for Question Master, so that nobody fills the wall for a badge.
    - Who enters a proposal for somebody else gets Lawmaker and Change maker for it, because the app only knows who submitted it.
    - Ten badges are for the teams that run the assembly. Who is in a team comes from ESN Accounts at login, or from the members of the ready-made permission role. ESN Accounts has no role for the Organising Committee, so an administrator adds its members to that role.
    - The badges for GA Chair, Administrator and Secretary depend on the names `international.agmchair`, `cnradmin` and `cnrsecretary` in ESN Accounts. They were never checked against the real login.
    - Whoever creates a vote is its scrutineer, so the chairing team also gets the badges for scrutineers.
- [x] **Delegates and proxies**
  - National boards register who represents their organisation at an event and who casts its vote, the GA CT confirms it, and the voter lists and roll calls can take it over. See [architecture.md](./architecture.md#delegates-and-proxies).
  - The number of delegates and proxies, the last day and the signed letter are settings under **Configurations > Assembly Rules**. The defaults follow the Statutes of July 2026 (34.1 and 38.4).
  - Raise the number of proxies by hand for a decision that needs a notarial deed. The app does not know which decisions those are.
  - Members of the International Board, Arbitration Board, Audit Commission and GA CT cannot be a delegate or hold a proxy.
- [x] **Phones, tablets and laptops**
  - `e2e/tier1/f38-every-screen-size.spec.ts` opens every screen, tab and main dialog on eight sizes with long names. It fails when something does not fit, is cut off or is too small to tap. **Add a new screen to its list.**
  - It uses Chromium with the size and touch of an iPhone, not Safari itself.
- [x] **Rehearsal**
  - A practice GA with 12 made-up seats under **Configurations > Rehearsal**: start, start over, end. People with "Take part in rehearsals" join it and choose who to play. See [architecture.md](./architecture.md#rehearsal).
  - Choices worth knowing:
    - It has a database of its own, so the database user must be allowed to create one. The user in `deploy/` is.
    - ESN Accounts login and e-mails do not work inside it, on purpose. Excel files from it are called `REHEARSAL-...`.
    - There is one rehearsal at a time, for everybody.
- [x] **Statistics page**
  - `/statistics` for people with `statistics.view`: people per country and section next to the number of accounts, over time and compared with the period before, what is read most, what people do, and the turnout of votes. See [architecture.md](./architecture.md#statistics).
  - Choices worth knowing:
    - Numbers of small countries and sections are left out. The limit is a setting, and 1 shows every number.
    - Opening the agenda and proposals is counted from migration `0020_statistics` on, not before.
    - Voting pages are not counted.
- [x] **Style of the Visual Identity Manual**
  - Colours, fonts, star and section bands follow ESN's manual; [visual-style.md](./visual-style.md) lists where we depart from it and why.
  - The new look of the e-mails only reaches new installations by itself, because the app never overwrites stored templates. In an existing one, reset them under **Configurations > Email Templates**.
- [x] **Links to questions, answers and live messages**
  - `/topics/{id}/standard?question={id}` opens one question, with `&answer={id}` at one answer, and `/topics/{id}/live?message={id}` one live message. The addresses are in `features/topics/links.ts`, and `qa-service.ts` uses the same in e-mails.
  - A link gives no access: the server checks the topic as always, and somebody who is not signed in comes back to the link after signing in.
- [x] **Overview of the Q&A**
  - `/topics/overview` shows every written question with its answers on one page, for everybody. People filter it, download it as Markdown, and print it or save it as PDF with their own browser, so the server makes no files.
  - Drafts are left out for administrators too, because the page is meant to be shared.
  - The Markdown file is made in the browser too (`overviewMarkdown.ts`). It opens in Google Docs. Text of members is escaped, so that it stays text.
- [x] **Similar questions**
  - While somebody writes a question, in a topic or on the live wall, the app shows up to five written questions like it, answered ones first.
  - It compares the stems of English words (`findSimilarQuestionIds`), so it does not find synonyms or spelling mistakes. It looks at questions, also of archived topics, but not at drafts, messages on the live wall or the text of answers.
- [x] **Reports that a live question was already answered**
  - Anybody who may react on the live wall can report a question, and point at a written question or describe where it was answered. Only people with `topics.moderate` see the reports, above the live wall. A report changes nothing by itself.
  - A moderator confirms (the question is completed, and everybody gets a link to the written question) or dismisses. "Undo completed" brings the reports back.
  - Reports are never in the event stream, because everybody can listen to it. The moderators' screen asks for them every 10 seconds.
- [x] **Links to agenda items, applications and voting tabs**
  - `/agenda?event=…&item=…`, `/opportunities/{id}?application=…` and `/voting/{id}/manage?tab=ballots|voters`. A new list uses `useLinkedElement` and `CopyLinkButton`.
- [x] **Follow and notify**
  - People follow a published proposal or topic and see at the bell when it changes. People with a seat hear when voting opens, and speakers when they are next or have the floor. See [architecture.md](./architecture.md#following-and-notifications).
  - Choices worth knowing:
    - Following sends no e-mails, because e-mail was a bottleneck at earlier assemblies.
    - On a live topic only opening and closing are reported, not the messages.
  - Notifications while the app is closed are off until somebody switches them on for a device.
    - The tests use a fake push service. **Try it on a real iPhone and a real Android phone** once the app runs on its own domain with HTTPS.
- [x] **Useful links and the menu**
  - Useful links have their own page (`/links`). People with `dashboard.manage` change them there.
  - What does not fit in the menu is under **More**, on phones and on laptops. See [architecture.md](./architecture.md#navigation).
- [x] **Live stream**
  - The chair pastes the address of the stream on the agenda, and people watch it next to the agenda and the speakers' list. See [architecture.md](./architecture.md#agenda).
  - A stream alone does not make a semi-virtual assembly. Statutes 37.3(c) also asks for speaking to each other and checking who takes part, which needs a meeting tool. Problems that disturbed the participation belong in the minutes (37.3(d)).
- [x] **Privacy and legal**
  - `/legal` shows the privacy policy, data protection information and other legal texts, also without signing in. Administrators write them there or link to another website.
  - Nothing is written for you: a new installation has two empty drafts, which only administrators see. Each organisation is responsible for its own texts.
- [x] **News**
  - News has its own section (`/news`) with full articles, an author, drafts, scheduled and pinned articles, and search. The dashboard shows the latest three. See [architecture.md](./architecture.md#news).
  - Existing announcements became articles, and links in e-mails that were already sent still work. An announcement with a date in the future used to be visible at once; it now appears on that date.
- [x] **Calendar**
  - Deadlines moved from the dashboard to a full calendar (`/calendar`) with a month and a list. The dashboard shows the next four dates. Every existing deadline became an entry. See [architecture.md](./architecture.md#calendar).
  - The API `/api/v1/calendar` replaces `/api/v1/deadlines`.
  - Not built: a subscription for Google or Apple Calendar.
- [x] **Register of decisions**
  - Everybody can search what the assemblies decided, with the vote and the text. Published votes and decided proposals appear by themselves; the team adds older decisions by hand or from a spreadsheet. See [architecture.md](./architecture.md#register-of-decisions).
  - The signed minutes and their register (ESN Statutes of July 2026, 40.2) stay the official record.
- [x] **Activity log**
  - Shows who changed what, under **Configurations > Activity Log**. See [architecture.md](./architecture.md#activity-log).
  - Choices worth knowing:
    - Administrators and the ready-made Audit Commission role can read it (`activity.view`). Nobody can change it.
    - Names and details are taken out after 36 months. Administrators can change that under **Configurations > Privacy**, to 24 months at least, so that it cannot be used to hide something.
    - Removing a member's data takes them out of the log, except for their username at what they did with extra rights. That stays until the period is over.
    - What members read is not logged. Opening and exporting confidential lists is.
- [x] **Dark mode**
  - Follows the device, or the choice under **Profile > Preferences**. See [visual-style.md](./visual-style.md#dark-mode).
  - The choice is kept in the browser and not in the account, so it also works before signing in and can differ per device. There is no migration.
- [ ] **Left for people**
  - Fill in and publish the texts under **Privacy and legal**, approved by the person responsible for data protection.
  - Mention the activity log in the privacy policy.
  - Check the periods in **Configurations > Privacy** after which the app deletes personal data, and name them in the privacy policy.
  - A login test with the real ESN Accounts. Until now only the fake one in `fake-cas/` was used. ESN's IT team has to allow the app's domain first.
  - A login test with the real OAuth login of ESN Accounts, with the checks in [oauth-login.md](./oauth-login.md#test-it-before-you-tell-people). It was built from a description by ESN Hungary and only tested against `fake-cas/`.
  - A trial assembly on a real server, with the projector of the venue, an Android phone and an iPhone.
  - A security review by somebody who did not write the code, of voting and login in particular.

---

## 5. Exact Verification Commands

All commands run from the repository root under **Node.js 24 LTS**:

```bash
# In the dev VM, ensure Node 24 LTS is active first:
source /opt/nvm/nvm.sh && nvm use 24

# 1. Start local dev infrastructure (PostgreSQL 18 :5432, Mailpit :1025/:8025, Fake CAS :8080)
pnpm dev:infra

# 2. Generate Prisma 7 client, apply migrations, and seed dev data
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# 3. Full static + unit + integration + invariant gate (lint, db:validate, typecheck, depcruise, unit + integration)
pnpm check

# Individual checks:
pnpm lint                 # biome check .
pnpm db:validate          # prisma validate
pnpm typecheck            # pnpm -r typecheck
pnpm lint:deps            # depcruise --config .dependency-cruiser.cjs apps packages
pnpm test:unit            # shared + api unit + route-policy-walker + web unit tests
pnpm test:integration     # api integration tests + role×route permission matrix (maxWorkers: 1)
pnpm build                # builds @ga-app/shared, @ga-app/api, @ga-app/web

# 4. Playwright M1 smoke suite (requires running API + built SPA / dev servers + compose.dev.yml)
pnpm smoke

# 5. Opaque-box E2E suite
E2E_WORKERS=1 pnpm --filter e2e typecheck
E2E_WORKERS=1 pnpm --filter e2e lint
E2E_WORKERS=1 pnpm --filter e2e test:m1
E2E_WORKERS=1 pnpm --filter e2e test:m2          # ... through test:m6
E2E_WORKERS=1 pnpm --filter e2e test:invariants
E2E_WORKERS=1 pnpm --filter e2e test:a11y
E2E_WORKERS=1 pnpm --filter e2e test:all

# 6. Stop local infrastructure when done
pnpm dev:infra:down
```

---

## 6. How to Resume From Here

### Option A — Resuming Inside This Development VM

1. Activate Node 24 LTS:

   ```bash
   source /opt/nvm/nvm.sh && nvm use 24
   ```
2. Inspect current git branches and worktrees in `/home/antigravity/Piratepie/GA-app`:

   ```bash
   git -C /home/antigravity/Piratepie/GA-app status
   git -C /home/antigravity/Piratepie/GA-app branch -vv
   git -C /home/antigravity/Piratepie/GA-app worktree list
   ```
3. **Never** modify `/home/antigravity/Piratepie/esn-assembly` (read-only reference).
4. All milestones are built. See Section 4 for what is left.
   - Commit and push checkpoints frequently, updating **Section 4 (Live Status Checklist)** of `docs/HANDOFF.md` at every milestone checkpoint.

### Option B — Resuming From a Fresh GitHub Clone

1. Clone the repository (Git 2.36+ supports SHA-256 object format automatically):

   ```bash
   git clone https://github.com/Piratepie/GA-app.git
   cd GA-app
   git branch -a
   git log --oneline --graph --decorate -n 15
   ```
2. Verify Node.js 24 LTS (`node -v`) and pnpm 10+ (`pnpm -v`), then install dependencies:

   ```bash
   pnpm install --frozen-lockfile
   ```
3. Start dev infrastructure and initialize the database:

   ```bash
   pnpm dev:infra
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed
   ```
4. Verify your baseline passes cleanly:

   ```bash
   pnpm check
   ```
5. Check out the active branch (or create the next milestone branch from `main` per Section 3), implement the milestone features and tests, keep `docs/HANDOFF.md` updated, and merge via `--no-ff` into `main` once all checks and milestone E2E tests pass.
