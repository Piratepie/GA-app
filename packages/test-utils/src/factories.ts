import crypto from 'node:crypto';
import {
  BUILT_IN_BADGES,
  type CategoryColor,
  DEFAULT_VOTING_RULES,
  ESN_DEFAULT_ROLE_MAP,
} from '@ga-app/shared';
import { createId } from '@paralleldrive/cuid2';
import type pg from 'pg';

export interface SeedUserFixture {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  sectionCode: string;
  section: string;
  country: string;
  isAdmin?: boolean;
  isDashboardManager?: boolean;
  isOpportunitiesManager?: boolean;
  isBanned?: boolean;
}

export const STANDARD_TEST_USERS: readonly SeedUserFixture[] = [
  {
    id: 'admin',
    email: 'admin@esn.org',
    firstName: 'Ada',
    lastName: 'Admin',
    roles: ['international.cnradmin'],
    sectionCode: 'BE-BRUS-INT',
    section: 'ESN International',
    country: 'Belgium',
    isAdmin: true,
  },
  {
    id: 'dashboard_mgr',
    email: 'dashboard@esn.nl',
    firstName: 'Daan',
    lastName: 'Dashboard',
    roles: ['national.regularboardmember'],
    sectionCode: 'NL-AMST-ESN',
    section: 'ESN Amsterdam',
    country: 'Netherlands',
    isDashboardManager: true,
  },
  {
    id: 'opp_mgr',
    email: 'opportunities@esn.it',
    firstName: 'Olivia',
    lastName: 'Opportunities',
    roles: ['international.officestaff'],
    sectionCode: 'IT-MILA-ESN',
    section: 'ESN Milano',
    country: 'Italy',
    isOpportunitiesManager: true,
  },
  {
    id: 'scrutineer',
    email: 'scrutineer@esn.nl',
    firstName: 'Sam',
    lastName: 'Scrutineer',
    roles: ['international.itcom', 'national.regularboardmember'],
    sectionCode: 'NL-UTRE-ESN',
    section: 'ESN Utrecht',
    country: 'Netherlands',
  },
  {
    id: 'delegate_nl',
    email: 'delegate.nl@esn.nl',
    firstName: 'Nora',
    lastName: 'Delegate',
    roles: ['local.regularboardmember'],
    sectionCode: 'NL-LEID-ESN',
    section: 'ESN Leiden',
    country: 'Netherlands',
  },
  {
    id: 'delegate_it',
    email: 'delegate.it@esn.it',
    firstName: 'Marco',
    lastName: 'Delegate',
    roles: ['local.regularboardmember'],
    sectionCode: 'IT-ROMA-ESN',
    section: 'ESN Roma',
    country: 'Italy',
  },
  {
    id: 'banned_user',
    email: 'banned@esn.es',
    firstName: 'Bram',
    lastName: 'Banned',
    roles: ['local.member'],
    sectionCode: 'ES-MADR-ESN',
    section: 'ESN Madrid',
    country: 'Spain',
    isBanned: true,
  },
  {
    id: 'restricted_user',
    email: 'restricted@esn.de',
    firstName: 'Rolf',
    lastName: 'Restricted',
    roles: ['local.regularboardmember'],
    sectionCode: 'DE-BERL-ESN',
    section: 'ESN Berlin',
    country: 'Germany',
  },
  {
    id: 'ga_secretary',
    email: 'secretary@esn.org',
    firstName: 'Gemma',
    lastName: 'Secretary',
    roles: ['international.cnrsecretary'],
    sectionCode: 'BE-BRUS-INT',
    section: 'ESN International',
    country: 'Belgium',
  },
  {
    id: 'board_member',
    email: 'board@esn.org',
    firstName: 'Ivo',
    lastName: 'International',
    roles: ['international.president'],
    sectionCode: 'BE-BRUS-INT',
    section: 'ESN International',
    country: 'Belgium',
  },
  {
    id: 'rep_it',
    email: 'representative@esn.it',
    firstName: 'Ilaria',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'IT-TORI-ESN',
    section: 'ESN Torino',
    country: 'Italy',
  },
  {
    id: 'proxy_es',
    email: 'proxy@esn.es',
    firstName: 'Paula',
    lastName: 'Proxy',
    roles: ['national.regularboardmember'],
    sectionCode: 'ES-VALE-ESN',
    section: 'ESN Valencia',
    country: 'Spain',
  },
  {
    id: 'rep_es',
    email: 'representative@esn.es',
    firstName: 'Sergio',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'ES-SEVI-ESN',
    section: 'ESN Sevilla',
    country: 'Spain',
  },
  {
    id: 'voter_de',
    email: 'voter@esn.de',
    firstName: 'Greta',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'DE-HAMB-ESN',
    section: 'ESN Hamburg',
    country: 'Germany',
  },
  {
    id: 'rep_de',
    email: 'representative@esn.de',
    firstName: 'Dieter',
    lastName: 'Representative',
    roles: ['national.regularboardmember'],
    sectionCode: 'DE-KOLN-ESN',
    section: 'ESN Köln',
    country: 'Germany',
  },
  {
    id: 'voter_fr',
    email: 'voter@esn.fr',
    firstName: 'Felix',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'FR-LYON-ESN',
    section: 'ESN Lyon',
    country: 'France',
  },
  {
    id: 'voter_pl',
    email: 'voter@esn.pl',
    firstName: 'Pola',
    lastName: 'Voter',
    roles: ['national.regularboardmember'],
    sectionCode: 'PL-KRAK-ESN',
    section: 'ESN Kraków',
    country: 'Poland',
  },
];

export async function createUserRow(
  pool: pg.Pool,
  overrides: Partial<SeedUserFixture> = {},
): Promise<SeedUserFixture> {
  const id = (overrides.id ?? `user_${createId().slice(0, 8)}`).toLowerCase();
  const user: SeedUserFixture = {
    id,
    email: overrides.email ?? `${id}@esn.org`,
    firstName: overrides.firstName ?? 'Test',
    lastName: overrides.lastName ?? 'User',
    roles: overrides.roles ?? ['local.member'],
    sectionCode: overrides.sectionCode ?? 'NL-TEST-ESN',
    section: overrides.section ?? 'ESN Test',
    country: overrides.country ?? 'Netherlands',
    isAdmin: overrides.isAdmin ?? false,
    isDashboardManager: overrides.isDashboardManager ?? false,
    isOpportunitiesManager: overrides.isOpportunitiesManager ?? false,
    isBanned: overrides.isBanned ?? false,
  };

  await pool.query(
    `INSERT INTO "users" (
      "id", "email", "first_name", "last_name", "roles",
      "section_code", "section", "country",
      "is_admin", "is_dashboard_manager", "is_opportunities_manager",
      "is_banned", "banned_at", "updated_at"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
    ON CONFLICT ("id") DO UPDATE SET
      "email" = EXCLUDED."email",
      "first_name" = EXCLUDED."first_name",
      "last_name" = EXCLUDED."last_name",
      "roles" = EXCLUDED."roles",
      "section_code" = EXCLUDED."section_code",
      "section" = EXCLUDED."section",
      "country" = EXCLUDED."country",
      "is_admin" = EXCLUDED."is_admin",
      "is_dashboard_manager" = EXCLUDED."is_dashboard_manager",
      "is_opportunities_manager" = EXCLUDED."is_opportunities_manager",
      "is_banned" = EXCLUDED."is_banned",
      "banned_at" = EXCLUDED."banned_at",
      "updated_at" = NOW()`,
    [
      user.id,
      user.email,
      user.firstName,
      user.lastName,
      user.roles,
      user.sectionCode,
      user.section,
      user.country,
      user.isAdmin,
      user.isDashboardManager,
      user.isOpportunitiesManager,
      user.isBanned,
      user.isBanned ? new Date() : null,
    ],
  );

  return user;
}

export async function createSessionCookie(
  pool: pg.Pool,
  userId: string,
  ttlDays = 7,
): Promise<{ rawToken: string; tokenHash: string; cookieHeader: string }> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO "sessions" ("id", "user_id", "expires_at", "created_at", "last_seen_at")
     VALUES ($1, $2, $3, NOW(), NOW())`,
    [tokenHash, userId.toLowerCase(), expiresAt],
  );

  return {
    rawToken,
    tokenHash,
    cookieHeader: `ga_session=${rawToken}`,
  };
}

export async function createCategoryRow(
  pool: pg.Pool,
  overrides: { id?: string; name?: string; color?: CategoryColor; archivedAt?: Date | null } = {},
): Promise<{ id: string; name: string; color: CategoryColor }> {
  const id = overrides.id ?? createId();
  const name = overrides.name ?? `Category ${id.slice(0, 6)}`;
  const color: CategoryColor = overrides.color ?? 'ESNcyan';
  await pool.query(
    `INSERT INTO "categories" ("id", "name", "color", "archived_at", "created_at", "updated_at")
     VALUES ($1, $2, $3::category_color, $4, NOW(), NOW())`,
    [id, name, color, overrides.archivedAt ?? null],
  );
  return { id, name, color };
}

export async function createGaEventRow(
  pool: pg.Pool,
  overrides: { id?: string; name?: string; archivedAt?: Date | null } = {},
): Promise<{ id: string; name: string }> {
  const id = overrides.id ?? createId();
  const name = overrides.name ?? `GA Event ${id.slice(0, 6)}`;
  await pool.query(
    `INSERT INTO "ga_events" ("id", "name", "archived_at", "created_at", "updated_at")
     VALUES ($1, $2, $3, NOW(), NOW())`,
    [id, name, overrides.archivedAt ?? null],
  );
  return { id, name };
}

export async function seedBaseFixtures(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO "app_configurations" (
        "id", "app_title", "app_subtitle", "support_email", "timezone",
        "users_origin_display", "hide_qa_topics", "hide_opportunities", "hide_voting", "hide_badges",
        "enabled_languages", "default_language", "voting_entity_label",
        "allowed_countries", "allowed_sections", "role_mapping", "voting_rules",
        "privacy_policy_url", "legal_entity_name", "updated_at"
      ) VALUES (
        1, 'Assembly app', 'General Assembly platform', 'support@esn.org', 'Europe/Brussels',
        'section', false, false, false, false,
        ARRAY['en'], 'en', 'Section',
        ARRAY[]::text[], ARRAY[]::text[], $1::jsonb, $2::jsonb,
        '', 'Erasmus Student Network', NOW()
      )
      ON CONFLICT ("id") DO NOTHING`,
      [JSON.stringify(ESN_DEFAULT_ROLE_MAP), JSON.stringify(DEFAULT_VOTING_RULES)],
    );

    if (BUILT_IN_BADGES.length > 0) {
      await client.query(
        `INSERT INTO "badges" ("id", "is_built_in", "name", "description", "image_url", "created_at", "updated_at")
         SELECT id, true, name, description, '/badges/' || id || '.svg', NOW(), NOW()
         FROM unnest($1::text[], $2::text[], $3::text[]) AS t(id, name, description)
         ON CONFLICT ("id") DO NOTHING`,
        [
          BUILT_IN_BADGES.map((b) => b.id),
          BUILT_IN_BADGES.map((b) => b.name),
          BUILT_IN_BADGES.map((b) => b.description),
        ],
      );
    }

    for (const user of STANDARD_TEST_USERS) {
      await client.query(
        `INSERT INTO "users" (
          "id", "email", "first_name", "last_name", "roles",
          "section_code", "section", "country",
          "is_admin", "is_dashboard_manager", "is_opportunities_manager",
          "is_banned", "banned_at", "updated_at"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
        ON CONFLICT ("id") DO UPDATE SET
          "email" = EXCLUDED."email",
          "first_name" = EXCLUDED."first_name",
          "last_name" = EXCLUDED."last_name",
          "roles" = EXCLUDED."roles",
          "section_code" = EXCLUDED."section_code",
          "section" = EXCLUDED."section",
          "country" = EXCLUDED."country",
          "is_admin" = EXCLUDED."is_admin",
          "is_dashboard_manager" = EXCLUDED."is_dashboard_manager",
          "is_opportunities_manager" = EXCLUDED."is_opportunities_manager",
          "is_banned" = EXCLUDED."is_banned",
          "banned_at" = EXCLUDED."banned_at",
          "updated_at" = NOW()`,
        [
          user.id,
          user.email,
          user.firstName,
          user.lastName,
          user.roles,
          user.sectionCode,
          user.section,
          user.country,
          user.isAdmin ?? false,
          user.isDashboardManager ?? false,
          user.isOpportunitiesManager ?? false,
          user.isBanned ?? false,
          user.isBanned ? new Date() : null,
        ],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
