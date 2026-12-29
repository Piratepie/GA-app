---

paths:

- "apps/api/src/core/activity/**"
- "apps/api/src/**/*routes.ts"

---

# Routes and the activity log

How it works: [Activity log](../../docs/architecture.md#activity-log). For a new route that changes something:

1. Add a line to `ACTIVITY_RULES` in `apps/api/src/core/activity/rules.ts`, or to `NOT_LOGGED` with the reason.
2. Add a new action to `packages/shared/src/schemas/activity.ts` and its text to the translation file. Never rename an action, because old entries keep the old name.
3. Add the route to the matrix in `apps/api/tests/invariants/matrix`.

A new field is only in the log after you add it to `apps/api/src/core/activity/snapshots.ts`. Read the comment there about what may never be in it: for example what somebody chose in a secret vote, or who wrote an anonymous message.
