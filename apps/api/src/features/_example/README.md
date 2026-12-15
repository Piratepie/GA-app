# Canonical Vertical Feature Slice Template (`_example`)

Every API feature under `apps/api/src/features/<feature>/` MUST follow this 3-file structure:

1. `repository.ts` — Pure database access via injected `PrismaClient`. No HTTP or Hono imports.
2. `service.ts` — Domain validation, business rules, authorization checks, and DTO mapping.
3. `routes.ts` — OpenAPI Hono route declarations using `defineRoute` with explicit `policy` (from `core/permissions`) and optional `module` (from `core/modules`). Never imports `core/db/*` or another feature's internal files.

These boundaries are mechanically enforced by `.dependency-cruiser.cjs` and Invariants #1 and #2.
