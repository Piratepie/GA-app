import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

export interface TestPostgresContext {
  container: StartedPostgreSqlContainer;
  connectionString: string;
  pool: pg.Pool;
  resetDatabase: () => Promise<void>;
  stop: () => Promise<void>;
}

const APPLICATION_TABLES = [
  'calendar_subscriptions',
  'push_devices',
  'push_keys',
  'document_seal',
  'notifications',
  'follows',
  'statistic_entries',
  'user_badges',
  'badges',
  'useful_links',
  'legal_documents',
  'calendar_links',
  'google_calendars',
  'calendar_entries',
  'communications',
  'voting_public_choices',
  'voting_results',
  'ticket_holder_changes',
  'voting_tickets',
  'voting_options',
  'voting_ballots',
  'voting_scrutineers',
  'voting_sessions',
  'application_attachments',
  'applications',
  'opportunity_managers',
  'opportunity_attachments',
  'opportunities',
  'user_drafts',
  'live_message_reports',
  'live_message_upvotes',
  'live_messages',
  'answer_claps',
  'answers',
  'question_upvotes',
  'questions',
  'related_topics',
  'topic_attachments',
  'topic_subjects',
  'topics',
  'starting_organisation_picks',
  'ga_events',
  'published_voting_weights',
  'national_organisations',
  'regions',
  'categories',
  'email_templates',
  'past_decisions',
  'app_configurations',
  'media_files',
  'sessions',
  'users',
] as const;

const deleteSqlByPool = new WeakMap<pg.Pool, string>();
let useTruncateFallback = false;

async function getDeleteSql(client: pg.PoolClient, pool: pg.Pool): Promise<string> {
  const cached = deleteSqlByPool.get(pool);
  if (cached) return cached;

  const { rows } = await client.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public'
       AND tablename NOT IN ('_prisma_migrations', 'permission_roles')
     ORDER BY tablename`,
  );
  const deletes = rows.map(({ tablename }) => `DELETE FROM "${tablename}";`).join('\n');
  const sql = [
    "SET LOCAL session_replication_role = 'replica';",
    deletes,
    `DELETE FROM "permission_roles" WHERE id NOT LIKE 'role-%';`,
    `UPDATE "permission_roles" SET esn_roles = '{}';`,
  ].join('\n');
  deleteSqlByPool.set(pool, sql);
  return sql;
}

async function resetDatabaseWithTruncate(pool: pg.Pool): Promise<void> {
  const quoted = APPLICATION_TABLES.map((t) => `"${t}"`).join(', ');
  await pool.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
  // The roles that come with the app are part of a migration, so they stay.
  await pool.query(`DELETE FROM permission_roles WHERE id NOT LIKE 'role-%'`);
  await pool.query(`UPDATE permission_roles SET esn_roles = '{}'`);
}

export async function resetDatabase(pool: pg.Pool): Promise<void> {
  if (useTruncateFallback) {
    await resetDatabaseWithTruncate(pool);
    return;
  }

  const client = await pool.connect();
  try {
    const sql = await getDeleteSql(client, pool);
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
  } catch (err: unknown) {
    await client.query('ROLLBACK').catch(() => undefined);
    // Non-superuser roles cannot set session_replication_role; fall back to TRUNCATE.
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === '42501') {
      useTruncateFallback = true;
      client.release();
      await resetDatabaseWithTruncate(pool);
      return;
    }
    throw err;
  } finally {
    if (!useTruncateFallback) {
      client.release();
    }
  }
}

export async function startTestPostgres(): Promise<TestPostgresContext> {
  const container = await new PostgreSqlContainer('postgres:18')
    .withDatabase('assembly_test')
    .withUsername('assembly')
    .withPassword('assembly')
    .withCommand([
      'postgres',
      '-c',
      'fsync=off',
      '-c',
      'synchronous_commit=off',
      '-c',
      'full_page_writes=off',
    ])
    .start();

  const connectionString = container.getConnectionUri();

  execFileSync('pnpm', ['--filter', '@ga-app/api', 'exec', 'prisma', 'migrate', 'deploy'], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
    },
    stdio: 'pipe',
  });

  const pool = new pg.Pool({ connectionString, max: 5 });

  return {
    container,
    connectionString,
    pool,
    resetDatabase: () => resetDatabase(pool),
    stop: async () => {
      await pool.end();
      await container.stop();
    },
  };
}
