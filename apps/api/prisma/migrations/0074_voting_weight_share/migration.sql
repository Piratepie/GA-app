-- Weights that were published before this column all follow Statutes 38.2: half is shared equally.
ALTER TABLE "published_voting_weights"
  ADD COLUMN "equal_share" JSONB NOT NULL DEFAULT '{"numerator": 1, "denominator": 2}';
ALTER TABLE "published_voting_weights" ALTER COLUMN "equal_share" DROP DEFAULT;
