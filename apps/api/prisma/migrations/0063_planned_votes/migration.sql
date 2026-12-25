-- When a vote opens and closes by itself. Emptied as soon as voting has started, which fills in
-- starts_at and ends_at.
ALTER TABLE "voting_sessions" ADD COLUMN "will_start_at" TIMESTAMPTZ(3);
ALTER TABLE "voting_sessions" ADD COLUMN "will_end_at" TIMESTAMPTZ(3);
ALTER TABLE "voting_sessions" ADD COLUMN "will_send_email" BOOLEAN NOT NULL DEFAULT false;
-- Who hears about it when the vote cannot open.
ALTER TABLE "voting_sessions" ADD COLUMN "planned_by_id" TEXT;
ALTER TABLE "voting_sessions" ADD CONSTRAINT "voting_sessions_planned_by_id_fkey"
  FOREIGN KEY ("planned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
