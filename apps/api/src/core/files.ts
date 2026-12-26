import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import type { StorageAdapter } from './storage/index.js';

interface Deps {
  prisma: PrismaClient;
  storage: StorageAdapter;
}

/**
 * Deletes files that nothing uses. Their id is then in no other table: not in a link, and not in a
 * text such as `<img src="/api/v1/media/images/ID">`. It looks in every text column, so that a new
 * feature with files or texts cannot lose them because somebody forgot to add it to a list.
 */
export async function deleteUnusedFiles(
  { prisma, storage }: Deps,
  uploadedBefore: Date,
): Promise<{ deleted: number; failed: string[] }> {
  const files = await prisma.mediaFile.findMany({
    where: { createdAt: { lt: uploadedBefore } },
    select: { id: true },
  });
  const unused = await withoutUse(
    prisma,
    files.map(({ id }) => id),
  );
  let deleted = 0;
  const failed: string[] = [];
  for (const id of unused) {
    try {
      deleted += await prisma.$transaction(async (tx) => {
        // Nothing can link to the file while it is locked. Somebody may have done that just before.
        await tx.$queryRaw`SELECT id FROM media_files WHERE id = ${id} FOR UPDATE`;
        const isUnused = (await withoutUse(tx, [id])).length > 0;
        return isUnused ? deleteFile(tx, storage, id) : 0;
      });
    } catch {
      failed.push(id);
    }
  }
  return { deleted, failed };
}

async function withoutUse(tx: Prisma.TransactionClient, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  // The activity log says what happened to a file, but does not use it
  const columns = await tx.$queryRaw<Array<{ table: string; column: string; isText: boolean }>>`
    SELECT table_name AS table, column_name AS column,
      data_type IN ('text', 'character varying') AS "isText"
    FROM information_schema.columns JOIN information_schema.tables USING (table_schema, table_name)
    WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
      AND table_name NOT IN ('media_files', 'activity_log')
      AND data_type IN ('text', 'character varying', 'json', 'jsonb', 'ARRAY')`;
  if (columns.length === 0) throw new Error('Found no columns to look for files in');

  let unused = ids;
  for (const { table, column, isText } of columns) {
    if (unused.length === 0) break;
    const [from, value] = [Prisma.raw(`"${table}"`), Prisma.raw(`"${column}"::text`)];
    // Large tables only have short texts. Those are compared as a whole, which is fast.
    const mayMention = isText ? Prisma.sql`${value} LIKE '%media%'` : Prisma.sql`TRUE`;
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      WITH texts AS MATERIALIZED (SELECT ${value} AS value FROM ${from} WHERE ${mayMention})
      SELECT id FROM unnest(${unused}::text[]) AS file(id)
      WHERE NOT EXISTS (SELECT 1 FROM ${from} WHERE ${value} = file.id)
        AND NOT EXISTS (SELECT 1 FROM texts WHERE position(file.id IN texts.value) > 0)`;
    unused = rows.map(({ id }) => id);
  }
  return unused;
}

/** Deletes files with their public copies, used or not. What fails stays for the clean-up. */
export async function deleteFiles(
  { prisma, storage }: Deps,
  ids: readonly string[],
): Promise<void> {
  await Promise.allSettled(ids.map((id) => deleteFile(prisma, storage, id)));
}

/** Returns how many files it deleted: the file itself and its copies. */
async function deleteFile(
  tx: Prisma.TransactionClient,
  storage: StorageAdapter,
  id: string,
): Promise<number> {
  const files = await tx.mediaFile.findMany({ where: { OR: [{ id }, { copyOfId: id }] } });
  for (const { storageKey, thumbnailKey } of files) {
    await storage.delete(storageKey);
    if (thumbnailKey) await storage.delete(thumbnailKey);
  }
  await tx.mediaFile.deleteMany({ where: { id: { in: files.map((file) => file.id) } } });
  return files.length;
}
