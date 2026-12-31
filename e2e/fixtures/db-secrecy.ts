import { Pool } from 'pg';
import { e2eEnv } from './env.js';

export interface StatisticEntrySample {
  readonly userHash: string;
  readonly expiresAt: Date;
}

/**
 * Strictly read-only PostgreSQL inspector scoped to:
 * 1. Core Invariant #4 ("Secret means secret"): voting_results schema & voting_public_choices 0-row check.
 * 2. Pseudonymised engagement statistics HMAC user_hash inspection (T1-F31-04).
 *
 * Never mutates database state; never used to bypass API creation or auth.
 */
export class DbSecrecyInspector {
  private readonly pool: Pool;

  constructor(connectionString = e2eEnv.databaseUrl) {
    this.pool = new Pool({
      connectionString,
      max: 2,
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async getTableColumns(tableName: string): Promise<string[]> {
    const res = await this.pool.query<{ column_name: string }>(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position ASC`,
      [tableName],
    );
    return res.rows.map((r) => r.column_name);
  }

  async assertVotingResultsSecrecySchema(): Promise<string[]> {
    const cols = await this.getTableColumns('voting_results');
    const forbidden = ['user_id', 'ticket_id', 'voter_id', 'created_at', 'updated_at', 'voted_at'];
    for (const col of forbidden) {
      if (cols.includes(col)) {
        throw new Error(
          `INVARIANT #4 VIOLATION: voting_results contains forbidden column "${col}" (columns: ${cols.join(', ')})`,
        );
      }
    }
    const expected = ['session_id', 'ballot_id', 'option_id', 'total_weight'];
    if (cols.length !== expected.length || !expected.every((c) => cols.includes(c))) {
      throw new Error(
        `INVARIANT #4 VIOLATION: voting_results expected strictly [${expected.join(', ')}], got [${cols.join(', ')}]`,
      );
    }
    return cols;
  }

  async countPublicChoicesForSession(sessionId: string): Promise<number> {
    const res = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
         FROM voting_public_choices
        WHERE session_id = $1`,
      [sessionId],
    );
    return res.rows[0]?.count ?? 0;
  }

  async inspectStatisticEntries(entityId: string): Promise<StatisticEntrySample[]> {
    const res = await this.pool.query<{ user_hash: string; expires_at: Date }>(
      `SELECT user_hash, expires_at
         FROM statistic_entries
        WHERE entity_id = $1
        LIMIT 25`,
      [entityId],
    );
    return res.rows.map((r) => ({
      userHash: r.user_hash,
      expiresAt: r.expires_at,
    }));
  }
}
