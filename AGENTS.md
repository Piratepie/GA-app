# Working in this repository

ESN Assembly: topics, live wall, opportunities and statutory voting for ESN General Assemblies. One installation per organisation. Student volunteers maintain it and hand it over about every six months, so choose the obvious solution over the clever one.

- [docs/architecture.md](./docs/architecture.md): how it fits together. Read this before changing code.
- [docs/HANDOFF.md](./docs/HANDOFF.md): decisions that are final, status, and choices worth knowing.
- [docs/visual-style.md](./docs/visual-style.md): colours, fonts and logo, after ESN's Visual Identity Manual. Read this before building a screen.
- [CONTRIBUTING.md](./CONTRIBUTING.md): setup, git workflow, code style.

## Commands

```bash
pnpm install && pnpm dev:infra && pnpm db:generate && pnpm db:migrate && pnpm db:seed
pnpm dev                      # web on :5173, API on :3000
pnpm check                    # lint, types, boundaries, unit and integration tests
pnpm e2e                      # builds, starts the app and runs all browser tests (about 20 minutes)
scripts/e2e.sh --grep @m2     # one milestone; or a test id such as T1-F25-01
```

`pnpm db:migrate` and `pnpm dev` need the environment variables listed in CONTRIBUTING.md. After a change in `packages/shared`, run `pnpm build:packages`.

## Where things go

| What                                                      | Where                                                |
| --------------------------------------------------------- | ---------------------------------------------------- |
| Request and response schemas, constants, voting maths     | `packages/shared/src`                                |
| API feature: `routes.ts` → `service.ts` → `repository.ts` | `apps/api/src/features/<name>`                       |
| Shared API parts (auth, mail, jobs, realtime, storage)    | `apps/api/src/core`                                  |
| Screens                                                   | `apps/web/src/features/<name>`                       |
| Shared UI parts                                           | `apps/web/src/components`                            |
| All text users see                                        | `apps/web/src/locales/en/translation.json`           |
| Database                                                  | `apps/api/prisma/schema.prisma` plus a new migration |

## Rules

1. **Every route declares who may use it.** Use `defineRoute` with a `policy` and, for a feature that can be switched off, a `module`. Add the route to the matrix in `apps/api/tests/invariants/matrix`. Tests fail otherwise. A route that changes something also needs a line in `apps/api/src/core/activity/rules.ts`. Ask for a permission, never for the name of a role: see [Permissions](./docs/architecture.md#permissions).
2. **A secret vote stays secret.** Never store, log or return who chose what in a `FORM_SECRET` session. Not in statistics, not in error reports.
3. **Vote maths uses BigInt fractions** from `packages/shared/src/voting`. Never floating point.
4. **Never reveal who wrote an anonymous live message**, in REST, SSE, exports or HTML. Administrators can ban the author without seeing the name.
5. **The server clock decides** whether something is open or closed. The browser only shows it.
6. **Never edit a migration that has been released.** Add a new one.
7. **Features do not import each other** in the API; share through `core`. In the web app, import another feature only through its `index.ts`. `pnpm lint:deps` checks this.
8. **No `any`, no lint suppressions, no skipped tests.**
9. **Accessible:** WCAG 2.1 AA. Label every control and make it work with a keyboard. Browser tests run axe.
10. **No requests to third parties** from the browser: no CDN, web fonts or analytics. The only exception is the player of the live stream, after somebody chooses to watch.
11. **Do not copy code, templates or images from the old `esn-assembly`.** Its licence does not allow it.
12. **Never commit secrets** or `.env` files.

Changes to voting, authentication, permissions and the database schema need a review by a person (see `.github/CODEOWNERS`).

## Before you call it done

- `pnpm check` passes, and so do the browser tests of the part you changed.
- New behaviour has a test that fails without your change.
- Text is in the translation file, and names say what they mean.
- `docs/` still tells the truth. If the app stores, shows or sends new personal data, or deletes it differently, update the tables in [docs/data-protection.md](./docs/data-protection.md).
- The pull request uses the headings of `.github/pull_request_template.md`. Tools that open one through the API do not fill it in by themselves.
