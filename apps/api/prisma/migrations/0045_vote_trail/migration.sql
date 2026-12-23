-- When the traces that PostgreSQL itself keeps of a secret vote were erased; null until then.
ALTER TABLE "voting_sessions" ADD COLUMN "trail_erased_at" TIMESTAMPTZ(3);
