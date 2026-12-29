---

paths:

- "apps/api/src/features/voting/**"
- "apps/web/src/features/voting/**"
- "packages/shared/src/voting/**"

---

# Voting

First read [Voting](../../docs/architecture.md#voting) and [the tables of a vote](../../docs/data-model.md#voting).

- **Never link a voter to a choice in a secret vote**: not in a table, log, error, statistic, live update or export. Also the time or the order of votes can give it away, so `voting_results` has only totals.
- **Casting a vote stays one transaction** that marks the seat as used and adds the weight. Do not split it or read first and write later, because then two requests at once can count twice.
- **Use the exact fractions** of `packages/shared/src/voting` for weights, majorities and the quorum, never a `number` with decimals.
- **Lock the settings with `lockMajorities`** in everything that starts or publishes a vote or saves its ballots.
- **The server fills in times.** The browser sends "now" or a number of minutes.
- The app warns about a missing quorum but does not block, because the chair decides.
- A person has to review the change. Say so in the pull request.
