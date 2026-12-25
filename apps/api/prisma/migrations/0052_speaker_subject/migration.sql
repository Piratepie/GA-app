-- What somebody wants to speak about, written when they join the speakers' list. Empty for the
-- entries from before, for responses, and for people the chair adds by name.
ALTER TABLE "speaker_requests" ADD COLUMN "title" TEXT NOT NULL DEFAULT '';
ALTER TABLE "speaker_requests" ADD COLUMN "context" TEXT NOT NULL DEFAULT '';
