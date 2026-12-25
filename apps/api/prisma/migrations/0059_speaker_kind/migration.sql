-- Whether somebody wants to ask a question, make a comment or start a discussion. NULL for the
-- entries from before, for responses, and for people the chair adds by name.
CREATE TYPE "speaker_kind" AS ENUM ('QUESTION', 'COMMENT', 'DISCUSSION');
ALTER TABLE "speaker_requests" ADD COLUMN "kind" "speaker_kind";
