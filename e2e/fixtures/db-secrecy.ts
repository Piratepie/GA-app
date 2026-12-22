import { Pool } from 'pg';
import { e2eEnv } from './env.js';

export interface TopicOrphanCounts {
  readonly questions: number;
  readonly questionUpvotes: number;
  readonly answers: number;
  readonly answerClaps: number;
  readonly liveMessages: number;
  readonly liveMessageUpvotes: number;
  readonly topicSubjects: number;
  readonly topicAttachments: number;
  readonly relatedTopics: number;
  readonly userDrafts: number;
}

export interface StatisticEntrySample {
  readonly userHash: string;
  readonly expiresAt: Date;
}

/**
 * Strictly read-only PostgreSQL inspector scoped to:
 * 1. Core Invariant #4 ("Secret means secret"): voting_results schema & voting_public_choices 0-row check.
 * 2. v1 Bug #9 cascade-orphan verification after topic deletion.
 * 3. Pseudonymised engagement statistics HMAC user_hash inspection (T1-F31-04).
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

  async countOrphanedTopicChildren(
    topicId: string,
    questionIds: string[] = [],
    answerIds: string[] = [],
    liveMessageIds: string[] = [],
  ): Promise<TopicOrphanCounts> {
    const qCount = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM questions WHERE topic_id = $1`,
      [topicId],
    );
    const qUpvotes =
      questionIds.length > 0
        ? await this.pool.query<{ count: number }>(
            `SELECT COUNT(*)::int AS count FROM question_upvotes WHERE question_id = ANY($1::text[])`,
            [questionIds],
          )
        : { rows: [{ count: 0 }] };
    const aCount =
      questionIds.length > 0
        ? await this.pool.query<{ count: number }>(
            `SELECT COUNT(*)::int AS count FROM answers WHERE question_id = ANY($1::text[])`,
            [questionIds],
          )
        : { rows: [{ count: 0 }] };
    const aClaps =
      answerIds.length > 0
        ? await this.pool.query<{ count: number }>(
            `SELECT COUNT(*)::int AS count FROM answer_claps WHERE answer_id = ANY($1::text[])`,
            [answerIds],
          )
        : { rows: [{ count: 0 }] };
    const mCount = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM live_messages WHERE topic_id = $1`,
      [topicId],
    );
    const mUpvotes =
      liveMessageIds.length > 0
        ? await this.pool.query<{ count: number }>(
            `SELECT COUNT(*)::int AS count FROM live_message_upvotes WHERE message_id = ANY($1::text[])`,
            [liveMessageIds],
          )
        : { rows: [{ count: 0 }] };
    const subjCount = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM topic_subjects WHERE topic_id = $1`,
      [topicId],
    );
    const attCount = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM topic_attachments WHERE topic_id = $1`,
      [topicId],
    );
    const relCount = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM related_topics WHERE topic_a_id = $1 OR topic_b_id = $1`,
      [topicId],
    );
    const draftCount = await this.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
         FROM user_drafts
        WHERE (type = 'QUESTION' AND ref_id = $1)
           OR (type = 'ANSWER' AND ref_id = ANY($2::text[]))`,
      [topicId, questionIds],
    );

    return {
      questions: qCount.rows[0]?.count ?? 0,
      questionUpvotes: qUpvotes.rows[0]?.count ?? 0,
      answers: aCount.rows[0]?.count ?? 0,
      answerClaps: aClaps.rows[0]?.count ?? 0,
      liveMessages: mCount.rows[0]?.count ?? 0,
      liveMessageUpvotes: mUpvotes.rows[0]?.count ?? 0,
      topicSubjects: subjCount.rows[0]?.count ?? 0,
      topicAttachments: attCount.rows[0]?.count ?? 0,
      relatedTopics: relCount.rows[0]?.count ?? 0,
      userDrafts: draftCount.rows[0]?.count ?? 0,
    };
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
