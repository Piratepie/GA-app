# Decisions and status

Three things that the code does not tell you: which decisions are final, which rules every change has to keep, and what was built with the choices behind it. [What is left](#what-is-left-before-the-first-release) is at the end. [How it was built](./history.md) has the milestones of the first version.

When you build something, add it to [the list of what is built](#what-is-built-and-choices-worth-knowing), with the choices somebody could wonder about later. How it works goes in [architecture.md](./architecture.md).

## Decisions that are final

### Decision 1 — Scope

- Questions, calls, statistics and voting in one app, built in six steps; see [history.md](./history.md).
- **Explicitly included in this build**:
  - Rotating-QR `ROLL_CALL` self check-in (informational attendance tracking only; does **not** hard-gate voting).
  - Optional `"voting is open"` email notification (`notify-voting-open`, plain notification with **no** personal link or secret token).
  - `IMMEDIATE` (in-room keyboard show-of-hands) voting mode, for whoever may run the vote (`voting.run`).
  - Badges (19 built-in badges with original clean-room EUPL-1.2 SVGs + custom badge CRUD + all 7 automatic award triggers) and Pseudonymised Engagement Statistics. There are more badges now, see "Automatic badges" below.
- **Explicitly deferred (out of scope for version 1.0)**:
  - S3 object storage driver (build `StorageAdapter` abstraction with `LocalStorageAdapter` first).
  - Importing data from another app. Every installation starts empty.
  - Outbound email bounce webhooks.

### Decision 2 — Authentication Protocol

- Implement **CAS 2/3 (`CasProvider` using `/serviceValidate` or `/p3/serviceValidate`)** + **`DevProvider`** (strictly hard-blocked when `NODE_ENV=production` by `assertSafeProductionConfig()` in `apps/api/src/env.ts`) + a containerized **`fake-cas`** server (`./fake-cas`, port `8080`) for local development and E2E testing behind `AuthProvider`.
- Since December 2026 also **OAuth 2.0 with PKCE**, next to CAS and off until an installation has its own client ID and secret. See [oauth-login.md](./oauth-login.md).
- Server-side revocable PostgreSQL sessions (`sessions` table, SHA-256 hashed token) delivered via the `ga_session` cookie (`HttpOnly; SameSite=Lax; Path=/`; `Secure` and named `__Host-ga_session` in production or when `APP_ORIGIN` is `https://`), with a 7-day sliding TTL (`SESSION_TTL_DAYS`) and **live DB permission loading on every request** (zero stale JWT/cache windows).

### Decision 3 — Statutory Voting Math & Ballot Rules

- **Ballot model**: Single-choice (+ implicit `Abstain`) ballots only. Integer voter seat weights (`1..999_999`).
- **Exact BigInt fraction arithmetic** (`packages/shared/src/voting/`): zero floating-point threshold comparisons.
- **Every organisation describes its own majorities** under Settings > Assembly Rules (`packages/shared/src/schemas/majorities.ts`). _Changed in December 2026: before, there were three fixed majorities and three settings that changed what they meant._ A majority says:
  - what an option needs: the most votes, or more than or at least a part such as 3/4;
  - what that part is counted over: the votes for an option (`VOTES_FOR_OPTIONS`), all votes cast with abstentions (`VOTES_CAST`), or all votes, also of those who did not vote (`ALL_VOTES`).
- **An option wins only alone**: with two options on the same highest number of votes, nobody wins.
- **The defaults follow ESN Statutes 33.2**: a relative majority (the most votes), a simple majority (more than 1/2) and a two-thirds majority (more than 2/3, so exactly 2/3 is not enough). Abstentions do not count for them. There are no presets per country, because we cannot keep those correct.
- **Roll call QR**: Attendance tracking only (informational for scrutineers; never hard-gates casting a ballot).
  - Since December 2026 people also type the number that appears after the code they scanned, so that a forwarded picture is never enough. Somebody in the room who also passes on the next number within seconds, by message or in a video call, can still check somebody in who is not there. Where that matters, call out the countries and tick them off by hand.

### Decision 4 — Repository, Git Format, Licence & Container Registry

- **Repository**: `Piratepie/GA-app`, with only original work. Never copy code, templates or images from `Piratepie/esn-assembly`: its licence (CC BY-NC-SA 4.0) does not allow it.
- **Git object format**: Keep **SHA-256** (`extensions.objectformat = sha256`) intact — never recreate or downgrade the repo to SHA-1.
- **Licence**: **EUPL-1.2** (`LICENSE` and all workspace `package.json` manifests).
- **Container image**: Parameterized GHCR path defaulting to `ghcr.io/piratepie/ga-app`.

### Decision 5 — Stack Close-Calls & Spec Tension Defaults

- **ORM & Database**: **PostgreSQL 18** + **Prisma 7** (`prisma@7.10.1` + `@prisma/adapter-pg`, pure TS client, versioned SQL migrations). Raw SQL inside a PostgreSQL transaction is used for atomic vote submission (`UPDATE voting_tickets ... WHERE voted_at IS NULL` + `UPDATE voting_results SET total_weight = total_weight + $weight`).
- **Localization**: **English (`en`)** initial locale + `i18next` JSON scaffolding (`apps/web/src/locales/en/translation.json`) ready for additional NO translations.
- **Media thumbnails**: Synchronous inline `sharp` 600×600 max-fit thumbnail generation on image upload.
- **Email templates (13 DB-stored per-locale MJML + Handlebars keys; the first eight are from this decision)**:
  1. `notify-new-question`
  2. `notify-new-answer`
  3. `notify-application-approved`
  4. `notify-application-rejected`
  5. `notify-voting-open` _(optional, plain notification — zero personal link/token)_
  6. `notify-new-communication`
  7. `notify-upcoming-deadline`
  8. `notify-guest-voting-code` _(optional)_
  9. `notify-proposal-reviewed`
  10. `notify-delegation-reviewed`
  11. `notify-data-deletion` _(warns administrators)_
  12. `notify-account-removal`
  13. `notify-proxy-asked`
- **Anonymous live messages**: Store internal `author_user_id` on anonymous `LIVE` messages so admins can execute atomic `delete-and-ban`; **strictly strip** `authorUserId` from all REST responses, SSE payloads, and DOM output for non-admin attendees (and never leak identity to attendees).

### Decision 6 — UI/UX & Accessibility

- Mobile-first React 19 + Vite SPA built with `shadcn/ui` (`@base-ui/react`) + Tailwind CSS v4.
- **WCAG 2.1 AA compliance** (`0` critical/serious `@axe-core/playwright` violations).
- **Zero third-party browser network requests** (EU privacy): fonts are self-hosted via `@fontsource/lato` and `@fontsource/oswald` (Poppins until 2026-12-23), ESN branding defaults applied locally, no external CDNs/fonts/analytics. Two exceptions since 2026-12-23, and both only after somebody chooses it. People who switch on phone notifications get them through the push service of their browser (Google, Apple, Mozilla or Microsoft). The player of the live stream (YouTube without cookies, or Vimeo) loads after somebody presses "Watch here".

---

## The 8 rules every change must keep

Tests check them on every pull request, and changing those tests needs a review by a person:

1. **Route Policy Walker** (`apps/api/tests/invariants/route-policy-walker.test.ts`): 100% of registered `/health` and `/api/*` Hono routes must declare an explicit policy middleware via `defineRoute({ policy: ... })` (from `core/permissions`). Zero unprotected routes.
2. **Permission Matrix** (`apps/api/tests/invariants/permission-matrix.test.ts`): Role × Route integration matrix proves forbidden actors receive `401`/`403`.
3. **One Person, One Vote**: 50 concurrent vote `POST`s for the same ticket → exactly `1` succeeds (`200`) and `49` fail (`409`), totals increment exactly once; retrying with the same `idempotencyKey` returns a `200` receipt with `0` extra increment.
4. **Secret Means Secret**: `voting_results` contains strictly 4 columns (`session_id`, `ballot_id`, `option_id`, `total_weight`, composite PK `("ballot_id", "option_id")`) with **zero** `user_id`, `ticket_id`, or timestamp columns; `0` rows in `voting_public_choices` for `FORM_SECRET` sessions; application/HTTP logs emit zero ballot choices on vote submission.
5. **Weights Add Up**: `fast-check` property tests prove exact BigInt fraction arithmetic in `packages/shared/src/voting/` across arbitrary weights, ties, zero valid votes (`W_valid = 0`), and all rule presets.
6. **Ticket Reassignment Safe**: Used tickets cannot be reassigned (`409`); reassigned tickets are immediately unusable by the old holder (`403`); an immutable `ticket_holder_changes` audit row is recorded; secret tokens are never exposed.
7. **Closed Means Closed**: Request-time `willCloseAt` checks block new questions, live messages (signed & anonymous), and applications immediately past deadline even before the 1-minute `pg-boss` sweep; `POST .../open` clears a past `willCloseAt`. `willOpenAt` works the same way for a planned opening.
8. **Banned & Roles Enforced + Zero Anonymous Leak**: Banned users cannot post questions, live messages (signed or anonymous), upvotes, or claps — while retaining read access and statutory voting seat access. Role-restricted topics block non-matching ESN roles. Anonymous live messages never expose `authorUserId` to non-admins.

### Working agreements

- **Single-instance-per-NO tenancy**: No table has a column for the organisation; singleton `AppConfiguration` row (`id = 1`).
- **Node.js 24 LTS**: Required (`>=24.0.0`, `pnpm >=10.0.0`). Production containers use `node:24-slim`.
- **Few browser tests at once**: Keep `E2E_WORKERS=1` (Playwright default), because they share one database. The database tests run four files at a time, each with a database of its own. If a small machine runs out of memory, add `--maxWorkers=1`: `pnpm --filter @ga-app/api test:integration --maxWorkers=1`.
- **Git**: Work on a branch and merge it with `git merge --no-ff`; [CONTRIBUTING.md](../CONTRIBUTING.md#2-git-workflow--branching-conventions) has the rest.

## What is built, and choices worth knowing

- [x] **M1 — Foundation, Schema, Auth, Core Platform & Configurations**
- [x] **E2E Phase B — Opaque-Box Playwright/API Suite**
  - The browser tests are in `e2e/`. Run them with `pnpm e2e` (builds, starts the app, runs everything) or `scripts/e2e.sh --grep @m2`.
- [x] **CI** — `.github/workflows/ci.yml` runs everything in `pnpm check` and the E2E suite on every pull request, split over parallel jobs. A step added to `pnpm check` runs there only if it is in `check:fast` or among the files of `tests/integration`; otherwise add it to the workflow too.
- [x] **M2 — In-App Voting**
  - API in `apps/api/src/features/voting/`, screens in `apps/web/src/features/voting/`, invariants #3, #4 and #6 in `apps/api/tests/integration/voting.integration.test.ts`.
  - Choices worth knowing:
    - `ENDED` and `OPEN` are computed from the server clock on each request; there is no job that closes a session.
    - Every ballot has a hidden "abstain" option in the database, so abstentions are counted like any other option.
    - Nobody can read results while voting is open, administrators included.
    - Creating and deleting sessions are permissions of their own; assigned scrutineers can do everything else in their session.
    - Every ballot has its own copy of its majority. A change of the settings also changes the copies of votes that are still being prepared, and never those of a vote that started or was published.
    - A ban does not take away a statutory vote. It does take away what a scrutineer may do.
    - A scrutineer cannot have a seat in the same vote (Statutes 38.8). In a vote of an event, the rules for delegates and proxies also count for seats that somebody gives by hand (19.1, 38.4).
    - Guest codes are stored as a hash and shown once. Only wrong codes count towards the rate limit, so guests who share the venue's network do not lock each other out.
  - Results are shown as bars, not as Recharts diagrams. The Excel file has the same numbers.
- [x] **M3 — Live Wall & Projector Mode** and **M4 — Standard Q&A Topics & Opportunities**
  - API in `features/topics` and `features/opportunities`, tests in `topics.integration.test.ts` and `opportunities.integration.test.ts`.
  - Choices worth knowing:
    - A deadline is checked on each request. The job that closes topics and calls only updates what is stored.
    - Search is PostgreSQL full-text search with English word forms (migration `0002_english_search`).
    - The app never shows who wrote an anonymous message, not even to administrators. They can ban the author without seeing the name, although a new name on the list of banned users can give it away.
    - Making a Q&A topic of an application makes public copies of the documents that the call marks as public, unless the administrator unticks them. A document that was private when it was handed in, or is private now, never goes into the topic; the server checks this. The originals stay private. The server accepts only approved applications, unless the request also approves a pending one. It does that after making the topic, so that the applicant gets no e-mail when that fails.
    - Additional managers of one call can edit it and review applications, but cannot appoint managers or delete it.
- [x] **M5 — Dashboard, Profile, Badges & Statistics**
  - API in `features/{dashboard,badges,users,statistics}`, charts in `apps/web/src/components/statistics`.
  - Choices worth knowing:
    - Notification e-mails for announcements and deadlines go out once, by a job that looks every minute.
    - The badge images in `apps/web/public/badges` were drawn for this project.
    - Statistics count people through a keyed hash. Changing `STATS_HMAC_SECRET` makes everyone count as new.
    - The nightly clean-up also deletes private files that nobody has used in an application for a week.
- [x] **M6 — Packaging, Self-Host Deploy, CI/CD, Docs & Load Test**
  - `Dockerfile`, `deploy/`, `load-tests/`, `.devcontainer/`, `.github/dependabot.yml` and the docs next to this file. `scripts/image-smoke.sh` runs the image with the files in `deploy/`, including a backup and a restart.
  - Choices worth knowing:
    - The app creates its settings, badges and e-mail templates itself at each start and never overwrites changes. `pnpm db:seed` only adds test users on top.
    - Run one app container: live updates and rate limits are in memory.
    - CI publishes `ghcr.io/piratepie/ga-app` as `edge` after a push to `main`, and as `1.0.0` and `latest` after a release with the tag `v1.0.0`. Installations use `latest`. **Until the first release, `latest` is a very early version** without later fixes for secret votes, so nobody should install it.
  - Load test on 2026-12-22, everything on one machine with 4 cores: 1,000 open live connections and 1,000 voters in 30 seconds. All votes counted once, 95% of the requests within 25 ms.
- [x] **Final hardening**
  - All 413 browser tests and everything in `pnpm check` passed on 2026-12-22.
  - Added: a Content-Security-Policy that only allows our own server, refusal of changes sent from other websites (`core/web-security.ts`), and cache headers for the web app.
  - Zod runs with `jitless` in the browser because of that policy (`apps/web/src/lib/zod.ts`).
- [x] **After the milestones**
  - Personal data (**Settings > Privacy**): old personal data is deleted every night, 12 months after the call, vote or assembly by default, and the IP addresses of voters after 3 months. Administrators are told 30 days before the first time and can postpone it. See "Old personal data" in `docs/architecture.md`. "Remove a member's data" keeps their posts and votes under a former member without a name. Accounts without a login for three years are removed 30 days after an e-mail, and everybody can download their own data on their profile page. E-mails already queued are not covered; pg-boss removes those itself.
  - A show of hands can be written down per seat. The totals are then derived from the seats (`voting_public_choices`).
  - List filters live in the address bar (`useUrlFilter`), and another filter starts at the first page again. `FilterPanel` keeps search visible and opens a dialog for secondary filters.
  - `useUnsavedGuard` warns before somebody leaves a form or a count with unsaved work. It covers links, the back button and closing the tab.
- [x] **Permission roles**
  - Permissions that administrators combine into roles, for the whole app or for one vote. See [architecture.md](./architecture.md#permissions).
  - Choices worth knowing:
    - The GA Chairing Team administers the app and the International Board does not: the team is independent from the board (Internal Rules 5.6). The ready-made International Board role can only publish its own open calls and keep the calendar. It decides on the applications for the calls it opened. Whoever opened a call, and the managers they added, can see its applications until an administrator takes them off the call, so check that when the board changes. Statutory calls, such as for candidates or for the Organising Committee (Statutes 35.1), are for the team, and the board cannot see those applications. Making a Q&A topic of an application is for the team too.
    - The Audit Commission can look but not change.
    - Nobody has a ready-made role until an administrator adds members, except the roles that come with an ESN role, such as International Board and Proposers.
    - The older lists of home page and calls managers still work and give the same permissions.
    - A ban takes away what somebody has through roles, the older lists, or as manager of one call.
    - Only people with every permission in a vote can change its scrutineers and helpers.
- [x] **Quorum check**
  - Rules per vote, from the ESN Statutes of July 2026: more than half of the votes (33.6 with 38.5, the default), more than half of the members to amend the Statutes or Internal Rules (70.3, 71.1), four fifths of the members to dissolve (73.2), or none for a second meeting.
  - A proxy counts as present, because a check-in marks every seat somebody holds.
- [x] **Live agenda**
  - Everybody sees the current item and the speakers' list, delegates ask for the floor on their phone, and `/agenda/projector` shows it all on the big screen, with an open vote and its published result. See [architecture.md](./architecture.md#agenda).
  - Every day of the assembly has its own tab, and the agenda opens on today.
  - The team first publishes the provisional agenda and later the final one. Everybody gets a notification, sees which of the two it is, and can compare it with what was published before. The app warns the team when one is due, by default 30 and 7 days before the assembly. In between, representatives of the National Organisations propose amendments, and the team accepts or declines each one with a reason. See [architecture.md](./architecture.md#agenda).
  - Every item shows from when until when, in the time zone of the app. When an item takes longer, the next ones move along. A time that the chair filled in, such as lunch, stays until the chair changes it. Somebody whose own clock is different also reads the zone. During a break, Now and the big screen say when the next item starts.
  - An item can have an explanation with links to documents, which everybody can open. The chair writes it, or whoever submitted the proposal that the item is about.
  - Rules, from the ESN Statutes of July 2026 and the Internal Rules: first come, first served, and the chair can close the list (38.12); procedural proposals suspend it (38.11), and somebody who was named may respond first (art. 3.6). The chair can set a speaking time (art. 3.5).
  - The app orders the list, but the chair can give the floor to anybody on it.
- [x] **Procedural proposals (points of order)**
  - Delegates make them on their phone, others object, and the chair takes them up one by one. See [architecture.md](./architecture.md#agenda).
  - Choices worth knowing:
    - The confirmed delegates of the event can make one and object (Statutes 34.4), without a role. Others of the same national board cannot. The ready-made role **Right to propose** gives it to the International Board and the chairing team. The chair can also enter a proposal for somebody.
    - Two groups cannot be registered as delegates, so add them to that role by name: everybody when voting is switched off, and the people of a National Organisation without the right to vote.
    - Without objections the chair can adopt it at once. The Statutes say so for closing the list (38.12) and for a secret vote (38.6); the app does the same for holding a vote and changing the agenda.
    - Excluding somebody always takes a secret vote with two thirds (34.5, 38.6). Only National Organisations may propose it; the app does not check that, the chair does.
    - The majorities are settings under **Settings > Assembly Rules**.
    - Adopting "close the speakers' list" closes it. For the other kinds the chair does what was decided.
    - After the assembly changed the agenda, the Agenda page has a link to the previous and the new one, with the reason and what differs. The chair takes the proposal up before changing any item, because the copy is made at that moment.
- [x] **"Now" page**
  - `/now` is the page to keep open during a plenary: it shows one thing at a time (an open vote, a procedural proposal, or who speaks), with the rest in rows that open. The chair leads from it too, and also extends and stops an open vote there. People vote on the page itself, and see the result there when it is published. Switching off the agenda in Settings hides it. See [architecture.md](./architecture.md#agenda).
  - It follows the event whose agenda changed last, or the one in `?event=`.
- [x] **Proposals and amendments**
  - National Organisations and the International Board submit them before the deadline, the GA team checks and publishes them, and everybody sees which words change. A published proposal can go on the agenda and to a vote with the right majority and quorum. See [architecture.md](./architecture.md#proposals).
  - Deadlines and majorities are settings under **Settings > Assembly Rules**. The defaults are in `packages/shared/src/schemas/ga-rules.ts`, from the ESN Statutes of July 2026 (70 to 72 and 33.5).
  - Not built: transitional procedures (70.6). The team can enter one itself after the deadline.
- [x] **Draft minutes**
  - The chair downloads them from the agenda as Markdown, because ESN works in Google Docs, or for Word. They have the form of the minutes of July 2026. What only people can write is a note between brackets. See [architecture.md](./architecture.md#draft-minutes).
  - From the ESN Statutes of July 2026: a record of all decisions, signatures, and 30 days to send them (40.1, a setting); technical problems that disturbed a vote (37.3); who voted what in a public vote (38.9).
  - The last day is the last day with a planned time on the agenda, or else the first day of the event.
- [x] **Automatic badges**
  - The app gives 25 of the 35 built-in badges by itself. Members see on their profile only the badges they have, and how they earned them; which others there are stays a surprise. The **Manage badges** link there opens the goals for people who may edit them. See [architecture.md](./architecture.md#badges).
  - Choices worth knowing:
    - Nothing is given for taking part in a vote, for anonymous messages or for applying, because the team can see who has a badge.
    - Seats ticked off by hand in a roll call count once the list is published. Checking in with the QR code counts at once.
    - Questions on the live wall do not count for Question Master, so that nobody fills the wall for a badge.
    - Who enters a proposal for somebody else gets Lawmaker and Change maker for it, because the app only knows who submitted it.
    - Ten badges are for the teams that run the assembly. Who is in a team comes from ESN Accounts at login, or from the members of the ready-made permission role. ESN Accounts has no role for the Organising Committee, so an administrator adds its members to that role.
    - The badges for GA Chair, Administrator and Secretary depend on the names `international.agmchair`, `cnradmin` and `cnrsecretary` in ESN Accounts. The real login gives `International.agmchair`, with a capital, so capitals make no difference. The other two names were never checked against it.
    - Whoever creates a vote is its scrutineer, so the chairing team also gets the badges for scrutineers.
- [x] **Delegates and proxies**
  - National boards register who represents their organisation at an event and who casts its vote, the GA CT confirms it, and the voter lists and roll calls can take it over. See [architecture.md](./architecture.md#delegates-and-proxies).
  - The number of delegates and proxies, the last day and the signed letter are settings under **Settings > Assembly Rules**. The defaults follow the Statutes of July 2026 (34.1 and 38.4).
  - The legal representative can sign in the app instead of adding a letter. The GA CT still has to check that this person is the legal representative. Decisions that need a notarial deed stay outside the app: ask the notary which proxy they accept.
  - Whoever gets a proxy has to accept it in the app before it counts. When that is not possible, somebody with the right to change seats can still give the seat of that vote by hand.
  - Raise the number of proxies by hand for a decision that needs a notarial deed. The app does not know which decisions those are.
  - Members of the International Board, Arbitration Board, Audit Commission and GA CT cannot be a delegate or hold a proxy.
  - Regional coordinators can see whether the National Organisations of their region registered, and only the GA CT confirms. A new installation starts with the five regions of ESN, and administrators can change them. The countries of each region are in migration 0076.
- [x] **Phones, tablets and laptops**
  - `e2e/tier1/f38-every-screen-size.spec.ts` opens every screen, tab and main dialog on eight sizes with long names. It fails when something does not fit, is cut off or is too small to tap. **Add a new screen to its list.**
  - It uses Chromium with the size and touch of an iPhone, not Safari itself.
- [x] **Rehearsal**
  - A practice GA with 12 made-up seats under **Settings > Assembly > Events > Rehearsal**: start, start over, end. People with "Take part in rehearsals" join it and choose who to play. See [architecture.md](./architecture.md#rehearsal).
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
  - The new look of the e-mails only reaches new installations by itself, because the app never overwrites stored templates. In an existing one, reset them under **Settings > E-mail Texts**.
- [x] **Links to questions, answers and live messages**
  - `/topics/{id}/standard?question={id}` opens one question, with `&answer={id}` at one answer, and `/topics/{id}/live?message={id}` one live message. The addresses are in `features/topics/domain/links.ts`, and `qa-service.ts` uses the same in e-mails.
  - A link gives no access: the server checks the topic as always, and somebody who is not signed in comes back to the link after signing in.
- [x] **Overview of the Q&A**
  - `/topics/overview` shows every written question with its answers on one page, for everybody. People filter it, download it as Markdown, and print it or save it as PDF with their own browser, so the server makes no files.
  - Drafts are left out for administrators too, because the page is meant to be shared.
  - The Markdown file is made in the browser too (`overviewMarkdown.ts`). It opens in Google Docs. Text of members is escaped, so that it stays text.
- [x] **Simple screens**
  - Each list first shows only what matters now, and search, filters and older things are one step further. See [architecture.md](./architecture.md#lists-and-search).
  - Choices worth knowing:
    - Every screen is for people who are not technical and look something up during an assembly. So what few of them need is still there, but behind a link or button.
    - Signing out is in the menu behind your name, because people rarely do it, and on a phone the button took the room of the name of the app.
    - The settings are one overview in four groups. Before an assembly you only need the first.
- [x] **Drafts and planned moments**
  - News, topics, calls and votes can be a draft, or appear at a chosen time. Topics, calls and votes can also open and close by themselves. See [architecture.md](./architecture.md#drafts-and-planned-moments).
  - Choices worth knowing:
    - Doing it by hand always works, and forgets the plan of a topic or call.
    - A planned vote needs a job to open it, because opening also fixes the ballots, voters and quorum. When it cannot open it stays closed, and the people who work on it get a notification.
- [x] **Ways to try it**
  - An [online demo](./online-demo.md) in GitHub Codespaces, [the whole app on your own computer](./try-locally.md), and a guide for [a group of testers](./test-group.md) and [whoever leads them](./test-session.md). The made-up assembly for all of them is in `.devcontainer/demo/sample-data.mjs`; your own computer starts empty until you ask for it.
  - CI starts the demo and the local version with every new image, so that they keep working.
- [x] **Similar questions**
  - While somebody writes a question, in a topic or on the live wall, the app shows up to five written questions like it, answered ones first.
  - It compares the stems of English words (`findSimilarQuestionIds`), so it does not find synonyms or spelling mistakes. It looks at questions, also of archived topics, but not at drafts, messages on the live wall or the text of answers.
- [x] **Reports that a live question was already answered**
  - Anybody who may react on the live wall can report a question, and point at a written question or describe where it was answered. Only people with `topics.moderate` see the reports, above the live wall. A report changes nothing by itself.
  - A moderator confirms (the question is completed, and everybody gets a link to the written question) or dismisses. "Undo completed" brings the reports back.
  - Reports are never in the event stream, because everybody can listen to it. The moderators' screen asks for them every 10 seconds.
- [x] **Links to agenda items, applications and voting tabs**
  - `/agenda?event=…&item=…`, `/opportunities/{id}?application=…` and `/voting/{id}/manage?tab=ballots|voters`. A new list uses `useLinkedElement` and `CopyLinkButton`.
- [x] **A hint to install the app**
  - In the profile and under notifications, with the steps for each device. See [architecture.md](./architecture.md#installing-the-app).
  - The tests imitate the browsers. **Install it on a real iPhone and a real Android phone** once the app runs on its own domain with HTTPS.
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
  - The chair pastes the address of the stream on the agenda, and people watch it on the Now page. See [architecture.md](./architecture.md#agenda).
  - A stream alone does not make a semi-virtual assembly. Statutes 37.3(c) also asks for speaking to each other and checking who takes part, which needs a meeting tool. Problems that disturbed the participation belong in the minutes (37.3(d)).
- [x] **Privacy and legal**
  - `/legal` shows the privacy policy, data protection information and other legal texts, also without signing in. Administrators write them there or link to another website.
  - Nothing is written for you: a new installation has two empty drafts, which only administrators see. Each organisation is responsible for its own texts.
- [x] **News**
  - News has its own section (`/news`) with full articles, an author, drafts, scheduled and pinned articles, and search. The home page shows the latest three. See [architecture.md](./architecture.md#news).
  - Existing announcements became articles, and links in e-mails that were already sent still work. An announcement with a date in the future used to be visible at once; it now appears on that date.
- [x] **Calendar**
  - Deadlines moved from the home page to a full calendar (`/calendar`) with a month and a list. The home page shows the next four dates. Every existing deadline became an entry. See [architecture.md](./architecture.md#calendar).
  - The API `/api/v1/calendar` replaces `/api/v1/deadlines`.
  - The team can link Google Calendars, and their events then show in the calendar. Tested with public Google Calendars, **not yet with a secret address**.
  - Everybody can show the calendar in Google Calendar, Apple Calendar or Outlook (**Connect a calendar** on the calendar page). **Not tried with the real Google, Apple or Outlook**, because they need a public address.
- [x] **Register of decisions**
  - Everybody can search what the assemblies decided, with the vote and the text. Published votes and decided proposals appear by themselves; the team adds older decisions by hand or from a spreadsheet. See [architecture.md](./architecture.md#register-of-decisions).
  - The signed minutes and their register (ESN Statutes of July 2026, 40.2) stay the official record.
- [x] **Activity log**
  - Shows who changed what, under **Settings > Activity Log**. See [architecture.md](./architecture.md#activity-log).
  - Choices worth knowing:
    - Administrators and the ready-made Audit Commission role can read it (`activity.view`). Nobody can change it.
    - Names and details are taken out after 36 months. Administrators can change that under **Settings > Privacy**, to 24 months at least, so that it cannot be used to hide something.
    - Removing a member's data takes them out of the log, except for their username at what they did with extra rights. That stays until the period is over.
    - What members read is not logged. Opening and exporting confidential lists is.
- [x] **Dark mode**
  - Follows the device, or the choice with the sun or moon in the menu. See [visual-style.md](./visual-style.md#dark-mode).
  - The choice is kept in the browser and not in the account, so it also works before signing in and can differ per device. There is no migration.

## What is left before the first release

The milestone [Version 1.0](https://github.com/Piratepie/GA-app/milestone/1) on GitHub is the list to keep up to date. Ideas for later are in [Version 1.1](https://github.com/Piratepie/GA-app/milestone/2). In short:

- **A real server:** follow [the installation guide](./install.md) on a temporary server and restore a backup there. The tests make a backup, but never put one back.
- **The login on that server:** repeat the [test with the real ESN Accounts](./test-esn-login.md), also on a phone and with somebody from a national board. On 2026-12-25 it worked on `http://localhost:3000` with two people, one of them the GA chair: name, section, country and roles were right. ESN Accounts writes roles with a capital (`International.agmchair`) and the country as `ESN the Netherlands`. It may have to allow the app's domain first.
- **The newer login (OAuth):** it was built from a description by ESN Hungary and only tested against `fake-cas/`. Do [these checks](./oauth-login.md#test-it-before-you-tell-people) before anybody relies on it.
- **Real phones:** a [test session](./test-session.md) with iPhones and Android phones, and phone notifications on both.
- **The calendar in other apps:** try it in the real Google Calendar, Apple Calendar and Outlook, once the app has a public address.
- **Votes by hand:** go through [Check the votes by hand](./check-votes.md) on a laptop and a phone. The expected results there come from the Statutes, not from the app.
- **The load test** on the real server, with 500 people and 100 vote holders. See [load-tests](../load-tests/README.md).
- **A review by somebody who did not write the code**, of voting and login in particular.

Whoever runs the app for an assembly has a list of their own: [Data protection](./data-protection.md#before-you-go-live) and [Before an assembly](./install.md#before-an-assembly).
