-- Who covered a question on the speakers' list before it got the floor. NULL for every other entry.
ALTER TABLE "speaker_requests" ADD COLUMN "covered_by" TEXT;
