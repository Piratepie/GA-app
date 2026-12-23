ALTER TYPE "email_template_key" ADD VALUE 'notify-proposal-reviewed';

ALTER TABLE "app_configurations" ADD COLUMN "hide_proposals" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "app_configurations" ADD COLUMN "ga_rules" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "ga_events" ADD COLUMN "starts_on" DATE;

CREATE TYPE "proposal_kind" AS ENUM ('STATUTES', 'INTERNAL_RULES', 'OTHER');
CREATE TYPE "proposer_type" AS ENUM ('BOARD', 'ORGANISATION');
CREATE TYPE "proposal_status" AS ENUM ('SUBMITTED', 'RETURNED', 'PUBLISHED', 'WITHDRAWN');
CREATE TYPE "proposal_outcome" AS ENUM ('ADOPTED', 'REJECTED');

CREATE TABLE "proposals" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "kind" "proposal_kind" NOT NULL,
    "number" INTEGER,
    "title" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "current_text" TEXT NOT NULL DEFAULT '',
    "proposed_text" TEXT NOT NULL DEFAULT '',
    "proposer" "proposer_type" NOT NULL,
    "proposer_name" TEXT NOT NULL,
    "submitted_by_id" TEXT NOT NULL,
    "status" "proposal_status" NOT NULL DEFAULT 'SUBMITTED',
    "review_note" TEXT,
    "outcome" "proposal_outcome",
    "voting_session_id" TEXT,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "proposals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "proposals_event_id_status_idx" ON "proposals"("event_id", "status");
CREATE INDEX "proposals_parent_id_idx" ON "proposals"("parent_id");
CREATE INDEX "proposals_submitted_by_id_idx" ON "proposals"("submitted_by_id");

ALTER TABLE "proposals" ADD CONSTRAINT "proposals_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_voting_session_id_fkey" FOREIGN KEY ("voting_session_id") REFERENCES "voting_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "agenda_items" ADD COLUMN "proposal_id" TEXT;
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Administrators may have changed or deleted these roles already.
UPDATE "permission_roles" SET "permissions" = array_append("permissions", 'proposals.manage') WHERE "id" = 'role-chairing-team';
-- Statutes 70.1: the International Board and the National Organisations. This role works at once,
-- because everything that is submitted is checked before others see it.
INSERT INTO "permission_roles" ("id", "name", "description", "permissions", "esn_roles") VALUES
  ('role-proposers', 'Proposers', 'Submits proposals and amendments for a National Organisation or the International Board.',
   ARRAY['proposals.submit'], ARRAY['INTERNATIONAL_BOARD', 'NATIONAL_BOARD'])
  ON CONFLICT DO NOTHING;
