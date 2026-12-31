-- Rights come from permission roles only. The two kinds of managers from before the roles become
-- ready-made roles, with the same people in them.
INSERT INTO "permission_roles" ("id", "name", "description", "permissions", "updated_at") VALUES
  ('role-dashboard-managers', 'Home page managers', 'Keeps the page Home: news, links and what it shows.', ARRAY['dashboard.manage'], NOW()),
  ('role-opportunities-managers', 'Calls managers', 'Manages all open calls and the applications for them.', ARRAY['opportunities.manage'], NOW());

INSERT INTO "permission_role_members" ("role_id", "user_id")
SELECT 'role-dashboard-managers', "id" FROM "users" WHERE "is_dashboard_manager"
UNION ALL
SELECT 'role-opportunities-managers', "id" FROM "users" WHERE "is_opportunities_manager";

-- Somebody is blocked when there is a moment since when.
UPDATE "users" SET "banned_at" = NOW() WHERE "is_banned" AND "banned_at" IS NULL;
UPDATE "users" SET "banned_at" = NULL WHERE NOT "is_banned" AND "banned_at" IS NOT NULL;

ALTER TABLE "users"
  DROP COLUMN "is_dashboard_manager",
  DROP COLUMN "is_opportunities_manager",
  DROP COLUMN "is_banned";

-- One name for one team.
UPDATE "permission_roles"
SET "name" = 'GA CT',
    "description" = 'The GA Chairing Team, for who does not have it in ESN Accounts. Prepares and leads the plenary: topics, live questions and votes.'
WHERE "id" = 'role-chairing-team' AND "name" = 'Chairing Team';
