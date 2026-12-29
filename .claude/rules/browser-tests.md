---

paths:

- "e2e/**"

---

# Browser tests

- **Run only your part:** `scripts/e2e.sh --grep F25`. All of them take about 20 minutes. Stop the app of the verify skill first, because both use the same database.
- **All tests share one database.** Give what you make a name with `uniqueRunId`, and change settings only inside `withConfigBackup`, which puts them back.
- **Import from `e2e/fixtures/index.ts`.** It has the test accounts, signing in, and helpers to make a topic, a call or a vote.
- **A new screen** gets a line in `e2e/tier1/f38-every-screen-size.spec.ts` and a check with `assertWcagAA`.
- **A new file** in `e2e/tier1` takes the next free number. Look at the open pull requests too.
- **A test that fails now and then** has a cause. Find it, and do not add a wait or a retry.
