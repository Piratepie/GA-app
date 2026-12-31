-- When the chair brought this question to the room. At most one question of a topic has it.
ALTER TABLE "live_messages" ADD COLUMN "discussed_at" TIMESTAMPTZ(3);
