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
  'push_devices',
  'push_keys',
  'notifications',
  'follows',
  'statistic_entries',
  'user_badges',
  'badges',
  'useful_links',
  'legal_documents',
  'calendar_links',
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
  'categories',
  'email_templates',
  'past_decisions',
  'app_configurations',
  'media_files',
  'sessions',
  'users',
] as const;

export async function resetDatabase(pool: pg.Pool): Promise<void> {
  const quoted = APPLICATION_TABLES.map((t) => `"${t}"`).join(', ');
  await pool.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
  // The roles that come with the app are part of a migration, so they stay.
  await pool.query(`DELETE FROM permission_roles WHERE id NOT LIKE 'role-%'`);
  await pool.query(`UPDATE permission_roles SET esn_roles = '{}'`);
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
