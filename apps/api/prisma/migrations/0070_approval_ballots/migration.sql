ALTER TABLE "voting_ballots" ADD COLUMN "is_approval" BOOLEAN NOT NULL DEFAULT false;

-- Ballots from before this column: the two pairs of options that the app itself fills in.
UPDATE "voting_ballots" AS ballot
SET "is_approval" = true
WHERE (
  SELECT array_agg("label" ORDER BY "sort_order")
  FROM "voting_options"
  WHERE "ballot_id" = ballot."id" AND NOT "is_abstain"
) IN (ARRAY['Approve', 'Reject'], ARRAY['In favour', 'Against']);
