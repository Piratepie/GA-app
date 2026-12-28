-- Why the chair did not give the floor to a question. NULL for every other entry.
ALTER TABLE "speaker_requests" ADD COLUMN "rejection_reason" TEXT;
