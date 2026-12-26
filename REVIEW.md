# Review instructions

For everybody who reviews a pull request here, also AI. The rules for the code are in [AGENTS.md](./AGENTS.md).

The worst failure is a vote that goes wrong during a General Assembly: a secret vote that can be traced to a person, a vote that counts twice or not at all, a wrong majority, or somebody voting without the right to. After that comes showing somebody what is not theirs, such as the author of an anonymous message, an application or a draft. These are always Important, however unlikely they look.

- A claim about behaviour needs a file and a line as evidence.
- If a problem is part of a pattern, name the other places too, so that all of them get fixed.
- When voting or its database tables change, also check what is left behind outside the API: in logs, in exports, and in how PostgreSQL stamps and keeps rows. A secret vote could once be traced that way.
- When a route is added or changed, check that its permission is narrow enough. The tests only check that it has one. The voter list could once be downloaded by everybody with any permission in a vote.
- When something can be deleted, check what still points to it, such as a seat on a voter list.
- When several people can tap at the same time (votes, seats, agenda, proxies), check that the database settles it, not an earlier read.
- When a migration changes a table that is in use, check that existing data survives.
- When new code does what other code here already does, name that code. This is not a Nit: two versions of one rule end up disagreeing.
- Skip lockfiles, generated code, and what CI already checks: formatting, types, imports between features.
- Style and naming are a Nit. Report five of those at most.
- In a second round, look only at what changed since the first.
