CREATE TYPE "motion_kind" AS ENUM ('HOLD_VOTE', 'CHANGE_AGENDA', 'CLOSE_LIST', 'SECRET_VOTE', 'EXCLUDE');
CREATE TYPE "motion_status" AS ENUM ('WAITING', 'OPEN', 'VOTING', 'ADOPTED', 'REJECTED', 'WITHDRAWN', 'DISMISSED');

CREATE TABLE "motions" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "item_id" TEXT,
    "kind" "motion_kind" NOT NULL,
    "status" "motion_status" NOT NULL DEFAULT 'WAITING',
    "text" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT,
    "guest_name" TEXT,
    "voting_session_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opened_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "motions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "motions_event_id_status_idx" ON "motions"("event_id", "status");
CREATE INDEX "motions_user_id_idx" ON "motions"("user_id");

CREATE TABLE "motion_objections" (
    "motion_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "motion_objections_pkey" PRIMARY KEY ("motion_id", "user_id")
);
CREATE INDEX "motion_objections_user_id_idx" ON "motion_objections"("user_id");

ALTER TABLE "motions" ADD CONSTRAINT "motions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "motions" ADD CONSTRAINT "motions_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "agenda_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "motions" ADD CONSTRAINT "motions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "motions" ADD CONSTRAINT "motions_voting_session_id_fkey" FOREIGN KEY ("voting_session_id") REFERENCES "voting_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "motion_objections" ADD CONSTRAINT "motion_objections_motion_id_fkey" FOREIGN KEY ("motion_id") REFERENCES "motions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "motion_objections" ADD CONSTRAINT "motion_objections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Statutes 34.4: delegates, the International Board and the chairing team have the right to
-- propose. Delegates who are not on a national board can be added to the role by name.
INSERT INTO "permission_roles" ("id", "name", "description", "permissions", "esn_roles") VALUES
  ('role-right-to-propose', 'Right to propose', 'Makes procedural proposals during the assembly, and objects to them.',
   ARRAY['agenda.propose'], ARRAY['INTERNATIONAL_BOARD', 'INTERNATIONAL_GA_CT', 'NATIONAL_BOARD'])
  ON CONFLICT DO NOTHING;
