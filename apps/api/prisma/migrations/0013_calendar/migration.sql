-- Calendar: every deadline becomes a calendar entry and keeps its id, texts and planned e-mail.
CREATE TYPE "calendar_entry_type" AS ENUM ('EVENT', 'DEADLINE', 'TASK');

ALTER TABLE "deadlines" RENAME TO "calendar_entries";
ALTER TABLE "calendar_entries" RENAME COLUMN "at" TO "starts_at";
ALTER TABLE "calendar_entries" RENAME CONSTRAINT "deadlines_pkey" TO "calendar_entries_pkey";
ALTER TABLE "calendar_entries" RENAME CONSTRAINT "deadlines_event_id_fkey" TO "calendar_entries_event_id_fkey";
ALTER INDEX "deadlines_at_idx" RENAME TO "calendar_entries_starts_at_idx";
ALTER TABLE "calendar_entries" ADD COLUMN "type" "calendar_entry_type" NOT NULL DEFAULT 'DEADLINE';
ALTER TABLE "calendar_entries" ADD COLUMN "ends_at" TIMESTAMPTZ(3);
ALTER TABLE "calendar_entries" ADD COLUMN "is_all_day" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "calendar_entries" ADD COLUMN "location" TEXT NOT NULL DEFAULT '';
ALTER TABLE "calendar_entries" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';

CREATE TABLE "calendar_links" (
    "id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "opportunity_id" TEXT,
    "topic_id" TEXT,
    "proposal_id" TEXT,
    "voting_session_id" TEXT,
    "communication_id" TEXT,

    CONSTRAINT "calendar_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "calendar_links_one_target" CHECK (
      num_nonnulls("opportunity_id", "topic_id", "proposal_id", "voting_session_id", "communication_id") = 1
    )
);
CREATE INDEX "calendar_links_entry_id_idx" ON "calendar_links"("entry_id");
CREATE INDEX "calendar_links_opportunity_id_idx" ON "calendar_links"("opportunity_id");
CREATE INDEX "calendar_links_topic_id_idx" ON "calendar_links"("topic_id");
CREATE INDEX "calendar_links_proposal_id_idx" ON "calendar_links"("proposal_id");
CREATE INDEX "calendar_links_voting_session_id_idx" ON "calendar_links"("voting_session_id");
CREATE INDEX "calendar_links_communication_id_idx" ON "calendar_links"("communication_id");

ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "calendar_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_voting_session_id_fkey" FOREIGN KEY ("voting_session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_communication_id_fkey" FOREIGN KEY ("communication_id") REFERENCES "communications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Administrators may have changed or deleted this role already. "dashboard.manage" still includes it.
UPDATE "permission_roles"
  SET "permissions" = "permissions" || ARRAY['calendar.manage']
  WHERE "id" = 'role-chairing-team';
