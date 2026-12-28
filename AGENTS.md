# Working in this repository

GA app: topics, live wall, calls and statutory voting for ESN General Assemblies. One installation per organisation. Student volunteers maintain it and hand it over about every six months, so choose the obvious solution over the clever one.

- [docs/architecture.md](./docs/architecture.md): how it fits together. Read this before changing code.
- [docs/data-model.md](./docs/data-model.md): the tables and their rules. Read this before you change the database.
- [docs/HANDOFF.md](./docs/HANDOFF.md): decisions that are final, status, and choices worth knowing.
- [docs/visual-style.md](./docs/visual-style.md): colours, fonts and logo, after ESN's Visual Identity Manual. Read this before building a screen.
- [docs/writing-guide.md](./docs/writing-guide.md): code, comments and docs that a newcomer can follow. Read this before you write any of them.
- [CONTRIBUTING.md](./CONTRIBUTING.md): setup, git workflow, code style.

## Commands

```bash
scripts/check.sh              # quick checks, about a minute; also installs what is missing on a fresh machine
scripts/check.sh --all        # plus the tests that need a database, about 6 minutes more; CI runs this
scripts/e2e.sh --grep F25     # browser tests of one part; without --grep all of them, about 20 minutes
```

CONTRIBUTING.md has the separate commands and the environment variables they need. After a change in `packages/shared`, run `pnpm build:packages`, because the apps use the built version.

## Rules

1. **Every route declares who may use it.** Use `defineRoute` with a `policy` and, for a feature that can be switched off, a `module`. Add the route to the matrix in `apps/api/tests/invariants/matrix`, and a route that changes something also to `apps/api/src/core/activity/rules.ts`. Tests fail otherwise. Ask for a permission and not for the name of a role, because each organisation makes its own roles: see [Permissions](./docs/architecture.md#permissions).
2. **A secret vote stays secret.** Do not store, log or return who chose what in a `FORM_SECRET` session, also not in statistics or error reports. A leak cannot be repaired afterwards.
3. **Vote maths uses the BigInt fractions** in `packages/shared/src/voting`. With floating point, a result of exactly two thirds can come out wrong.
4. **Do not reveal who wrote an anonymous live message**, in REST, SSE, exports or HTML. Administrators can ban the author without seeing the name.
5. **The server clock decides** whether something is open or closed, because the clock of a phone can be wrong. The browser only shows it.
6. **Never edit a migration that has been released.** Add a new one, because Prisma does not run a changed migration again on a database that already has it.
7. **Features in the API share code through `core`**, not by importing each other, so that one can be changed or switched off alone. In the web app, import another feature through its `index.ts`. `pnpm lint:deps` checks this.
8. **Fix the cause when a check fails.** No lint suppressions, no skipped tests, and no test changed only to make it pass. The volunteers after us rely on these checks.
9. **Everybody can use it:** WCAG 2.1 AA. Label every control and make it work with a keyboard. Browser tests run axe, but that finds only part of the problems.
10. **The browser loads nothing from third parties:** no CDN, web fonts or analytics, because that shows them who takes part. The only exception is the player of the live stream, after somebody chooses to watch.
11. **All text that people see is in `apps/web/src/locales/en/translation.json`**, so that it can be translated.
12. **Do not copy code, templates or images from `esn-assembly`.** Its licence does not allow it.
13. **Keep secrets and `.env` files out of git.** This repository is public.
14. **Search before you write.** Use the helper, component or rule that is already there. When you repair a mistake, search for the same mistake elsewhere and repair the shared cause.

Changes to voting, authentication, permissions and the database schema need a review by a person (see `.github/CODEOWNERS`).

## Before you call it done

- `scripts/check.sh --all` passes, and so do the browser tests of the part you changed. If you cannot run something, say so.
- You tried it in the running app, if people can notice the change: see [the verify skill](./.claude/skills/verify/SKILL.md).
- New behaviour has a test that fails without your change.
- You read the whole change once more as a newcomer, and removed what it no longer needs.
- `docs/` still tells the truth. If the app stores, shows or sends new personal data, or deletes it differently, update the tables in [docs/data-protection.md](./docs/data-protection.md).
- The pull request uses the headings of `.github/pull_request_template.md`. Tools that open one through the API do not fill it in by themselves.
