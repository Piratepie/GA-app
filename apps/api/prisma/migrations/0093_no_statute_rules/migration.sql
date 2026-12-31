-- Rules and dates of the statutes are no longer settings. A question keeps its own copy of the
-- majority it needs, and a seat its own weight.
DROP TABLE "published_voting_weights";
ALTER TABLE "app_configurations" DROP COLUMN "majorities", DROP COLUMN "ga_rules";

-- The reminder to publish the agenda in time is gone, with its daily job.
DELETE FROM "notifications" WHERE "event" = 'agenda.deadline';
DO $$
BEGIN
  IF to_regclass('pgboss.schedule') IS NOT NULL THEN
    DELETE FROM pgboss.schedule WHERE name = 'agenda-deadlines';
  END IF;
END $$;
