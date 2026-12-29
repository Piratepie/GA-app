---

paths:

- "apps/api/prisma/**"

---

# Database

Follow the steps in [To change the database](../../docs/data-model.md#to-change-the-database). These go wrong most often:

- **Never edit a migration that is on `main`.** Add a new one.
- **Take the lines about `search_vector` out** of what Prisma writes. With them the migration fails.
- **Look at the open pull requests for the next free number**, because two branches easily take the same one.
- **What Prisma does not know** is only in the migrations, such as checks and special indexes: see [the list](../../docs/data-model.md#what-prisma-does-not-know). `schema.prisma` does not show them.
- **A new table** changes the number in `schema-and-seed.integration.test.ts` and needs a place in `docs/data-model.md`. No check finds a table that is missing there.
- **Personal data** also needs a moment when it is deleted, and a line in `docs/data-protection.md`.
- A person has to review the change. Say so in the pull request.
