-- The majority rules a vote was held under. Without this copy, a later change of the organisation's
-- defaults would also change the outcome of votes from the past.
ALTER TABLE "voting_sessions" ADD COLUMN "applied_majority_rules" JSONB;
