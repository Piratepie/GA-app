import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/**
 * The practice GA has a database of its own, next to the real one. Nothing in the app can read or
 * change both, and throwing the practice GA away is dropping its database.
 */

const SUFFIX = '_rehearsal';
const MAX_NAME_LENGTH = 63;
const MIGRATIONS_DIR = fileURLToPath(new URL('../../prisma/migrations', import.meta.url));

export interface RehearsalDatabase {
  url: string;
  name: string;
}

export function rehearsalDatabaseOf(databaseUrl: string): RehearsalDatabase {
  const url = new URL(databaseUrl);
  const realName = decodeURIComponent(url.pathname.slice(1));
  const name = `${realName}${SUFFIX}`;
  // PostgreSQL cuts off longer names, which could make it the name of another database
  if (!realName || Buffer.byteLength(name) > MAX_NAME_LENGTH) {
    throw new Error('The name of the database is missing or too long for a practice GA');
  }
  url.pathname = `/${encodeURIComponent(name)}`;
  return { url: url.href, name };
}

async function withClient<T>(url: string, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  // Without a listener, a connection that is cut off would end the whole app
  client.on('error', () => undefined);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

interface Migrations {
  combinedSql: string;
  fingerprint: string;
}

let cachedMigrations: Promise<Migrations> | undefined;

function readMigrations(): Promise<Migrations> {
  cachedMigrations ??= (async () => {
    const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
    const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    const scripts = await Promise.all(
      folders
        .sort()
        .map((name) => fs.readFile(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8')),
    );
    const combinedSql = scripts.join('\n');
    const fingerprint = crypto.createHash('sha256').update(combinedSql).digest('hex');
    return { combinedSql, fingerprint };
  })();
  return cachedMigrations;
}

export async function dropDatabase(realUrl: string): Promise<void> {
  const { name } = rehearsalDatabaseOf(realUrl);
  await withClient(realUrl, (client) =>
    client.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(name)} WITH (FORCE)`),
  );
}

/** Replaces the practice database with an empty one that has the same tables as the real one. */
export async function recreateDatabase(realUrl: string): Promise<RehearsalDatabase> {
  const target = rehearsalDatabaseOf(realUrl);
  const templateDb = process.env.REHEARSAL_TEMPLATE_DB;
  if (templateDb) {
    await withClient(realUrl, async (client) => {
      await client.query(
        `DROP DATABASE IF EXISTS ${pg.escapeIdentifier(target.name)} WITH (FORCE)`,
      );
      await client.query(
        `CREATE DATABASE ${pg.escapeIdentifier(target.name)} TEMPLATE ${pg.escapeIdentifier(templateDb)}`,
      );
    });
    return target;
  }
  const { combinedSql } = await readMigrations();
  await withClient(realUrl, async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(target.name)} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${pg.escapeIdentifier(target.name)}`);
  });
  await withClient(target.url, async (client) => {
    await client.query('BEGIN');
    try {
      await client.query(combinedSql);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    }
  });
  return target;
}

/** Notes that the practice GA is complete, for which version of the tables, and since when. */
export async function markComplete(realUrl: string, startedAt: Date): Promise<void> {
  const { name } = rehearsalDatabaseOf(realUrl);
  const { fingerprint } = await readMigrations();
  const note = pg.escapeLiteral(`${fingerprint} ${startedAt.toISOString()}`);
  await withClient(realUrl, (client) =>
    client.query(`COMMENT ON DATABASE ${pg.escapeIdentifier(name)} IS ${note}`),
  );
}

/**
 * When the practice GA started, or null when there is none that this version can use. An update of
 * the app that changes the tables therefore ends the practice GA.
 */
export async function findComplete(realUrl: string): Promise<Date | null> {
  const { name } = rehearsalDatabaseOf(realUrl);
  const { fingerprint } = await readMigrations();
  const { rows } = await withClient(realUrl, (client) =>
    client.query<{ note: string | null }>(
      `SELECT shobj_description(oid, 'pg_database') AS note FROM pg_database WHERE datname = $1`,
      [name],
    ),
  );
  const [version, startedAt] = rows[0]?.note?.split(' ') ?? [];
  return version === fingerprint && startedAt ? new Date(startedAt) : null;
}
