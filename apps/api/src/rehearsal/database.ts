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
  scripts: string[];
  fingerprint: string;
}

async function readMigrations(): Promise<Migrations> {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const scripts = await Promise.all(
    folders
      .sort()
      .map((name) => fs.readFile(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8')),
  );
  const fingerprint = crypto.createHash('sha256').update(scripts.join('\n')).digest('hex');
  return { scripts, fingerprint };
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
  const { scripts } = await readMigrations();
  await dropDatabase(realUrl);
  await withClient(realUrl, (client) =>
    client.query(`CREATE DATABASE ${pg.escapeIdentifier(target.name)}`),
  );
  await withClient(target.url, async (client) => {
    for (const script of scripts) await client.query(script);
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
