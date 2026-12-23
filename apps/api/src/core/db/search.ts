import { Prisma } from '../../generated/prisma/client.js';

/** Matches whole words (with English stemming) as well as parts of the title. */
export function searchCondition(titleColumn: Prisma.Sql, search: string): Prisma.Sql {
  const contains = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  return Prisma.sql`(
    "search_vector" @@ (websearch_to_tsquery('english', ${search}) || websearch_to_tsquery('simple', ${search}))
    OR ${titleColumn} ILIKE ${contains}
  )`;
}
