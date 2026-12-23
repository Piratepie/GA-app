# Architecture

One Node process serves the API, the web app and the background jobs. PostgreSQL holds all data, and uploaded files are on a volume. Caddy sits in front for HTTPS. There is one installation per organisation, so no data is shared between organisations.

```text
browser ── HTTPS ── Caddy ── app (Hono) ──┬── PostgreSQL 18  (data, login sessions, job queue)
                                          ├── /data/files    (uploads)
                                          ├── SMTP server
                                          └── ESN Accounts   (CAS login)
```

**Run one app container.** Live updates go through memory (`core/realtime/hub.ts`) and so do rate limits, so a second container would miss events. One process handles a large assembly: see [load-tests](../load-tests/README.md).

## A request

`app.ts` puts the middleware and the feature routers together. For each request:

1. The session cookie is looked up in the database, and the user's permissions are read fresh. A ban or a new role works at once.
2. The route's **policy** (`core/permissions/policies.ts`) decides whether this user may go on, and its **module** whether the feature is switched on.
3. Zod checks the input with a schema from `packages/shared`.
4. `routes.ts` calls `service.ts` (the rules), which calls `repository.ts` (the database).
5. Errors all have the same shape: `{ error: { code, message, details? } }`.

The web app uses the same schemas and types from `packages/shared`.

## Permissions

A **permission** is one thing somebody may do, such as `voting.run`. The list is in `packages/shared/src/permissions/catalog.ts`. A **role** is a set of permissions that administrators put together under **Configurations > Permission Roles**, so a new team needs no new code.

- Somebody has a role as a member, because of an ESN role, or as a **helper** in one vote only. Roles add up. Administrators have every permission.
- Scrutineers of a vote have all permissions that exist for a single vote (`SESSION_PERMISSIONS`).
- `core/permissions/effective.ts` works out what a user may do, on every request. Routes ask for it with `requirePermission` or `requireSessionPermission`, never for the name of a role.
- The web app gets the result in `user.permissions` and `session.myPermissions`, and hides what somebody cannot do. The server decides.
- Only administrators can change roles and the general settings. Otherwise a role could give itself more.
- The five ready-made roles come from migration `0005_permission_roles`. They are examples: they can be changed or deleted, and no code depends on them.

**To add a permission:** add it to the catalog, use it in the policy of the routes, add its label and hint under `permissions` in the translation file, and add its routes to `apps/api/tests/invariants/matrix/permissions.ts`.

## Voting

- A **session** has ballots (questions) and **tickets** (seats). A ticket belongs to a user or a guest and has a weight.
- Casting a vote is one database transaction. It marks the ticket as used only if it was not used yet, then adds the weight to the totals. Fifty identical requests at once still count once, and a retry gets the same receipt.
- For a secret session only the totals are stored. There is no record of who chose what, so nobody can look it up later, including us.
- A session is open or ended by the server clock on each request. No job has to close it.
- Majorities are calculated with exact fractions in `packages/shared/src/voting`.
- The **quorum** comes from the roll call of the same event in which somebody was checked in last (`features/voting/quorum.ts`). Seats are matched by their voter identifier. The app warns but never blocks, because the chair decides. What it was when voting started is stored with the results.
- Guests sign in with a one-time code. Only a hash of it is stored.

## Agenda

- An event has one agenda with items. At most one item is the current one, and each item has its own speakers' list.
- Every change locks the row of the agenda first (`withLockedAgenda`), so two taps or two chairs cannot get in each other's way. The answer is always the whole agenda.
- The order of the speakers' list is worked out when it is read: procedural proposals, then responses, then the others, each in the order of asking.
- The speaking time counts from the clock of the server, so every screen shows the same.

## Proposals

- An amendment is a proposal with a `parentId`. Its current text is the text of that proposal.
- Status: `SUBMITTED`, then `RETURNED` or `PUBLISHED`, or `WITHDRAWN`. Until it is published, only its submitter and people with `proposals.manage` can see it.
- Deadlines are worked out from the first day of the event and the settings in `app_configurations.ga_rules` (`packages/shared/src/proposals/deadlines.ts`). Without a first day, only the team can submit. People with `proposals.manage` are not held to a deadline.
- A new setting of this kind needs no migration: add it to `GaRulesSchema` with a default, and to `AssemblyRulesTab.tsx`.
- The app prepares the vote, but does not take over its result. A person records the decision.

## Following and notifications

- `deps.notifier` (`core/notifications/notifier.ts`) tells people something: `notify` for people you name, `notifyFollowers` for everybody who follows it. It stores a line for the bell at the top and never fails the action itself.
- The events are in `NOTIFICATION_EVENTS` in `packages/shared`. **For a new one**, add it there and to `notifications.events` in the translation file, and call the notifier.
- **To make something else followable**, add it to `FollowTargetTypeSchema` and `follow-targets.ts`, show `<FollowButton>` on its page, and call `notifier.forget` where it is deleted.
- While a notification is unread, the same event about the same thing only raises its count, so a busy topic is one line.
- A title is read by everybody who gets it. Never put a draft, the author of a message or a vote in it.
- People switch groups off on the page of the bell. After 90 days notifications are deleted.
- **On a phone or laptop while the app is closed** (web push): `core/push/sender.ts` sends the same news to the devices on which somebody switched it on. The browser shows it with `apps/web/public/sw.js`.
  - Google, Apple, Mozilla or Microsoft delivers it. The text is encrypted for the device, so they see when a device gets something, but not what. The server only calls addresses of these four (`core/push/services.ts`).
  - The keys that prove who sends it are made on first use and kept in `push_keys`. Without that table (for example in a new database) everybody has to switch it on again.
  - A device belongs to one person. Signing out removes it, and so does somebody else who opens the app on it.
  - An iPhone or iPad only allows this for an app on the home screen (iOS 16.4 or newer).
  - Administrators switch it off for everybody in **Configurations > Modules & Features**.

## Live updates

The browser keeps one `EventSource` connection per channel: the user, a topic, a voting session or an agenda. An event says what changed, and the browser then fetches or updates that part. After a lost connection everything on screen is fetched again.

## Background jobs

`pg-boss` runs jobs from PostgreSQL inside the app process: closing topics and opportunities, notification e-mails, and a nightly clean-up of old login sessions, drafts, statistics and unused files. A deadline is also checked on each request, so a late job never lets something through.

## Statistics

Visits are stored with a keyed hash instead of a user id. Without `STATS_HMAC_SECRET` nobody can link them to a person. They are removed after three years and a month.

## Tests

| Kind        | Where                                   | What for                                                   |
| ----------- | --------------------------------------- | ---------------------------------------------------------- |
| Unit        | next to the code, `apps/api/tests/unit` | rules and calculations                                     |
| Integration | `apps/api/tests/integration`            | API with a real PostgreSQL                                 |
| Invariants  | `apps/api/tests/invariants`             | every route has a policy; every role gets the right answer |
| Browser     | `e2e`                                   | complete flows, accessibility, no third-party requests     |
| Load        | `load-tests`                            | 1,000 voters at once                                       |
