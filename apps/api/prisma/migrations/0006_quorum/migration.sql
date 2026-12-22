CREATE TYPE "quorum_rule" AS ENUM ('HALF_OF_VOTES', 'HALF_OF_SEATS', 'FOUR_FIFTHS_OF_SEATS', 'NONE');

ALTER TABLE "voting_sessions" ADD COLUMN "quorum_rule" "quorum_rule" NOT NULL DEFAULT 'HALF_OF_VOTES';
-- Who was present when voting started, or when a show of hands was published. Null: not known.
ALTER TABLE "voting_sessions" ADD COLUMN "applied_quorum" JSONB;
