-- Roles an administrator puts together from single permissions.
CREATE TABLE "permission_roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "esn_roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "permission_roles_name_key" ON "permission_roles"("name");

CREATE TABLE "permission_role_members" (
    "role_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "permission_role_members_pkey" PRIMARY KEY ("role_id","user_id")
);
CREATE INDEX "permission_role_members_user_id_idx" ON "permission_role_members"("user_id");

-- Somebody who has a role in one vote only.
CREATE TABLE "voting_helpers" (
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,

    CONSTRAINT "voting_helpers_pkey" PRIMARY KEY ("session_id","user_id","role_id")
);
CREATE INDEX "voting_helpers_user_id_idx" ON "voting_helpers"("user_id");
CREATE INDEX "voting_helpers_role_id_idx" ON "voting_helpers"("role_id");

ALTER TABLE "permission_role_members" ADD CONSTRAINT "permission_role_members_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "permission_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "permission_role_members" ADD CONSTRAINT "permission_role_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voting_helpers" ADD CONSTRAINT "voting_helpers_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voting_helpers" ADD CONSTRAINT "voting_helpers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voting_helpers" ADD CONSTRAINT "voting_helpers_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "permission_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Roles to start from. Nobody has them until an administrator adds members or ESN roles.
INSERT INTO "permission_roles" ("id", "name", "description", "permissions") VALUES
  ('role-scrutineer', 'Scrutineer', 'Prepares, runs and publishes votes. Cannot create or delete them.',
   ARRAY['voting.view', 'voting.setup', 'voting.run', 'voting.checkin', 'voting.seats', 'voting.publish']),
  ('role-check-in', 'Check-in helper', 'Marks who is present at a roll call, and nothing else.',
   ARRAY['voting.checkin']),
  ('role-audit-commission', 'Audit Commission', 'Looks into every vote, its voter list and its results, without changing anything.',
   ARRAY['voting.view', 'statistics.view']),
  ('role-international-board', 'International Board', 'Publishes topics, opportunities and news, and answers questions. No access to votes.',
   ARRAY['topics.manage', 'topics.answer', 'opportunities.manage', 'dashboard.manage']),
  ('role-chairing-team', 'Chairing Team', 'Prepares and leads the plenary: topics, live questions and votes.',
   ARRAY['topics.manage', 'topics.moderate', 'voting.view', 'voting.create', 'voting.setup', 'voting.run', 'voting.checkin', 'voting.seats', 'voting.publish', 'categories.manage']);
