import { BUILT_IN_BADGES } from '@ga-app/shared';
import { resetDatabase } from '@ga-app/test-utils';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../../prisma/seed.js';

describe('Schema Introspection, Voting Secrecy, DB Constraints & Idempotent Seed (PG 18)', () => {
  let pool: pg.Pool;
  let dbUrl: string;

  beforeAll(() => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) throw new Error('TEST_DATABASE_URL not set');
    dbUrl = url;
    pool = new pg.Pool({ connectionString: dbUrl, max: 3 });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('contains all 60 normalized tables and upholds voting_results strict secrecy schema', async () => {
    const tablesRes = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name != '_prisma_migrations'
       ORDER BY table_name`,
    );
    expect(tablesRes.rows).toHaveLength(60);

    const votingResultsCols = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'voting_results'
       ORDER BY column_name`,
    );
    expect(votingResultsCols.rows.map((r) => r.column_name)).toEqual([
      'ballot_id',
      'option_id',
      'session_id',
      'total_weight',
    ]);
  });

  it('enforces CHECK constraints, expression unique indexes, and generated tsvector FTS', async () => {
    await resetDatabase(pool);
    await runSeed(dbUrl);

    // 1. Singleton CHECK (id = 1) rejects id = 2
    await expect(
      pool.query(
        `INSERT INTO "app_configurations" ("id", "role_mapping", "voting_rules", "updated_at")
         VALUES (2, '{}'::jsonb, '{}'::jsonb, NOW())`,
      ),
    ).rejects.toThrow(/app_configurations_singleton_check/);

    // 2. Generated tsvector auto-populates on topics and matches plainto_tsquery
    const cat = await pool.query<{ id: string }>(`SELECT id FROM "categories" LIMIT 1`);
    const ev = await pool.query<{ id: string }>(`SELECT id FROM "ga_events" LIMIT 1`);
    const catId = cat.rows[0]?.id;
    const evId = ev.rows[0]?.id;
    expect(catId).toBeDefined();
    expect(evId).toBeDefined();

    await pool.query(
      `INSERT INTO "topics" ("id", "type", "name", "content", "category_id", "event_id", "updated_at")
       VALUES ('topic_a', 'STANDARD', 'Sustainability Strategy', 'Mobility and climate charter', $1, $2, NOW()),
              ('topic_b', 'STANDARD', 'Budget Review', 'Annual financial plan', $1, $2, NOW())`,
      [catId, evId],
    );

    const ftsRes = await pool.query<{ id: string }>(
      `SELECT id FROM "topics" WHERE "search_vector" @@ plainto_tsquery('simple', 'climate')`,
    );
    expect(ftsRes.rows.map((r) => r.id)).toEqual(['topic_a']);

    // 3. Related topics CHECK (topic_a_id < topic_b_id)
    await expect(
      pool.query(
        `INSERT INTO "related_topics" ("topic_a_id", "topic_b_id") VALUES ('topic_b', 'topic_a')`,
      ),
    ).rejects.toThrow(/related_topics_order_check/);

    await pool.query(
      `INSERT INTO "related_topics" ("topic_a_id", "topic_b_id") VALUES ('topic_a', 'topic_b')`,
    );

    // 4. Voting tickets CHECK (weight between 1 and 999999) + case-insensitive unique label per session
    await pool.query(
      `INSERT INTO "voting_sessions" ("id", "name", "type", "updated_at")
       VALUES ('sess_1', 'Test Vote', 'FORM_SECRET', NOW())`,
    );

    await expect(
      pool.query(
        `INSERT INTO "voting_tickets" ("id", "session_id", "voter_identifier", "label", "weight")
         VALUES ('t_zero', 'sess_1', 'v0', 'ESN Zero', 0)`,
      ),
    ).rejects.toThrow(/voting_tickets_weight_check/);

    await expect(
      pool.query(
        `INSERT INTO "voting_tickets" ("id", "session_id", "voter_identifier", "label", "weight")
         VALUES ('t_big', 'sess_1', 'vbig', 'ESN Big', 1000000)`,
      ),
    ).rejects.toThrow(/voting_tickets_weight_check/);

    await pool.query(
      `INSERT INTO "voting_tickets" ("id", "session_id", "voter_identifier", "label", "weight")
       VALUES ('t_1', 'sess_1', 'nl-1', 'ESN Netherlands', 5)`,
    );

    await expect(
      pool.query(
        `INSERT INTO "voting_tickets" ("id", "session_id", "voter_identifier", "label", "weight")
         VALUES ('t_2', 'sess_1', 'nl-2', 'esn netherlands', 3)`,
      ),
    ).rejects.toThrow(/voting_tickets_session_id_label_lower_key/);

    // 5. Voting results CHECK (total_weight >= 0)
    await pool.query(
      `INSERT INTO "voting_ballots" ("id", "session_id", "text", "majority_type", "sort_order")
       VALUES ('bal_1', 'sess_1', 'Motion 1', 'SIMPLE', 0)`,
    );
    await pool.query(
      `INSERT INTO "voting_options" ("id", "ballot_id", "label", "sort_order")
       VALUES ('opt_1', 'bal_1', 'Yes', 0)`,
    );
    await expect(
      pool.query(
        `INSERT INTO "voting_results" ("session_id", "ballot_id", "option_id", "total_weight")
         VALUES ('sess_1', 'bal_1', 'opt_1', -5)`,
      ),
    ).rejects.toThrow(/voting_results_total_weight_nonneg_check/);

    await pool.query(
      `INSERT INTO "voting_results" ("session_id", "ballot_id", "option_id", "total_weight")
       VALUES ('sess_1', 'bal_1', 'opt_1', 0)`,
    );
  });

  it('runs seed.ts twice idempotently with exact expected counts', async () => {
    await resetDatabase(pool);
    await runSeed(dbUrl);
    await runSeed(dbUrl);

    const [cfg, badges, templates, users] = await Promise.all([
      pool.query<{ count: string }>('SELECT COUNT(*) FROM "app_configurations"'),
      pool.query<{ count: string }>('SELECT COUNT(*) FROM "badges"'),
      pool.query<{ count: string }>('SELECT COUNT(*) FROM "email_templates"'),
      pool.query<{ count: string }>('SELECT COUNT(*) FROM "users"'),
    ]);

    expect(Number(cfg.rows[0]?.count)).toBe(1);
    expect(Number(badges.rows[0]?.count)).toBe(BUILT_IN_BADGES.length);
    expect(Number(templates.rows[0]?.count)).toBe(12);
    expect(Number(users.rows[0]?.count)).toBe(13);
  });

  it('shows people with their country in a new installation', async () => {
    await resetDatabase(pool);
    await runSeed(dbUrl);
    const { rows } = await pool.query(
      'SELECT "users_origin_display", "voting_entity_label" FROM "app_configurations"',
    );
    expect(rows).toEqual([{ users_origin_display: 'country', voting_entity_label: 'Country' }]);
  });
});
