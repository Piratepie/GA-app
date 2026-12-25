---

name: verify
description: Check a change in the running app, the way a delegate or the chair would use it. Use before committing a change that people can notice, and when somebody asks whether something works.
---

# Try a change in the running app

Tests can pass while the feature is broken. Here you start the real app with made-up accounts and use what you changed.

## Start the app

From the root of the repository, also on a fresh clone. Run the second command in the background; the first time takes about a minute.

```bash
. scripts/prepare.sh
scripts/e2e.sh --serve > /tmp/app.log 2>&1
```

It is ready when `/tmp/app.log` says `Ready: http://localhost:3000`. After changing code, stop it and start it again, because it runs the built version. E-mails arrive on <http://localhost:8025>.

The database keeps its data between runs. The browser tests use the same one, so do not run them at the same time.

## Use it

Take a screenshot of a page as one of the test accounts, on a laptop and a phone, and look at both pictures:

```bash
pnpm --filter e2e exec node screenshot.mjs admin /topics /tmp/shots
```

It fails when the page logs an error or a request fails. Accounts: `admin` and `ga_secretary` are in the GA Chairing Team and may do everything, `board_member` is in the International Board, `voter_nl` and `rep_nl` are on the national board of the Netherlands, `voter_it` on that of Italy, `proxy_es` on that of Spain and the one to try proxies with, `delegate_nl` and `delegate_it` are from a local section, `banned_user` is banned. All of them are in `e2e/fixtures/personas.ts`.

To click through something, write a short Playwright script in `.tmp/` that starts like `e2e/screenshot.mjs`, or call the API with the cookie of `POST /api/v1/auth/dev/login`. The guided tour in `docs/try-locally.md` shows how to make a session, a vote or an agenda.

## What to check

1. Go through the part that changed, from the first click to the result.
2. Try something that should be refused: a delegate who opens an administrator's page, a vote after closing time, an empty form.
3. If the change comes near a secret vote or an anonymous message, look at what the API returns and what `/tmp/app.log` says. Neither may show who chose or wrote something.
4. Run the browser tests of that part, after stopping the app: `scripts/e2e.sh --grep "F25"` (the numbers are in the file names in `e2e/tier1`).

Report what you did, what you saw and what you could not check, with the screenshots. If something was already slow or broken before your change, say so instead of working around it.
