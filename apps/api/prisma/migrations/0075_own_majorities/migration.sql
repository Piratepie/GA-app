-- An organisation describes its own majorities, and every ballot keeps a copy of the one it needs.
-- This replaces three fixed majorities and the settings that changed what they meant. Everything
-- keeps the rules it had, so the results of earlier votes stay the same.

CREATE FUNCTION pg_temp.majority(type TEXT, rules JSONB) RETURNS JSONB LANGUAGE SQL AS $$
  SELECT jsonb_build_object(
    'id', type,
    'name', CASE type
      WHEN 'RELATIVE' THEN 'Relative majority'
      WHEN 'SIMPLE' THEN 'Simple majority'
      ELSE 'Two-thirds majority'
    END,
    'needed', CASE type
      WHEN 'RELATIVE' THEN 'null'::jsonb
      WHEN 'SIMPLE' THEN '{"numerator": 1, "denominator": 2}'::jsonb
      ELSE '{"numerator": 2, "denominator": 3}'::jsonb
    END,
    'isInclusive', CASE type
      WHEN 'RELATIVE' THEN false
      WHEN 'SIMPLE' THEN NOT COALESCE((rules->>'simpleStrict')::boolean, true)
      ELSE COALESCE((rules->>'twoThirdsInclusive')::boolean, false)
    END,
    'countedOver', CASE
      -- Who has the most votes does not depend on it
      WHEN type = 'RELATIVE' THEN 'VOTES_FOR_OPTIONS'
      WHEN COALESCE((rules->>'excludeAbstentions')::boolean, true) THEN 'VOTES_FOR_OPTIONS'
      ELSE 'VOTES_CAST'
    END
  )
$$;

ALTER TABLE "app_configurations" ADD COLUMN "majorities" JSONB;
UPDATE "app_configurations" SET "majorities" = jsonb_build_array(
  pg_temp.majority('RELATIVE', "voting_rules"),
  pg_temp.majority('SIMPLE', "voting_rules"),
  pg_temp.majority('TWO_THIRDS', "voting_rules")
);
ALTER TABLE "app_configurations" ALTER COLUMN "majorities" SET NOT NULL;

-- The rules a vote was held under come first, then its own rules, then those of the organisation.
ALTER TABLE "voting_ballots" ADD COLUMN "majority" JSONB;
UPDATE "voting_ballots" AS ballot
SET "majority" = pg_temp.majority(
  ballot."majority_type"::text,
  COALESCE(
    session."applied_majority_rules",
    session."majority_rules_override",
    (SELECT "voting_rules" FROM "app_configurations" WHERE "id" = 1)
  )
)
FROM "voting_sessions" AS session
WHERE session."id" = ballot."session_id";

-- A vote with its own rules gets its own majority, which the settings do not change later.
UPDATE "voting_ballots" AS ballot
SET "majority" = ballot."majority" || jsonb_build_object(
  'id', 'OWN_' || (ballot."majority"->>'id'),
  'name', (ballot."majority"->>'name') || ' (own rules of this vote)'
)
FROM "voting_sessions" AS session
WHERE session."id" = ballot."session_id" AND session."majority_rules_override" IS NOT NULL;
ALTER TABLE "voting_ballots" ALTER COLUMN "majority" SET NOT NULL;

ALTER TABLE "voting_ballots" DROP COLUMN "majority_type";
ALTER TABLE "voting_sessions" DROP COLUMN "applied_majority_rules", DROP COLUMN "majority_rules_override";
ALTER TABLE "app_configurations" DROP COLUMN "voting_rules";
DROP TYPE "majority_type";
