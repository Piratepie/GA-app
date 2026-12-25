-- When a vote opens and closes by itself. Emptied as soon as voting has started, which fills in
-- starts_at and ends_at.
ALTER TABLE "voting_sessions" ADD COLUMN "will_start_at" TIMESTAMPTZ(3);
ALTER TABLE "voting_sessions" ADD COLUMN "will_end_at" TIMESTAMPTZ(3);
ALTER TABLE "voting_sessions" ADD COLUMN "will_send_email" BOOLEAN NOT NULL DEFAULT false;
