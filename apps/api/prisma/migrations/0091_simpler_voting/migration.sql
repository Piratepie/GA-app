-- One list of who may vote per event. Its votes and roll calls copy it when they open.
ALTER TABLE "voting_tickets" ADD COLUMN "event_id" TEXT, ALTER COLUMN "session_id" DROP NOT NULL;
CREATE UNIQUE INDEX "voting_tickets_event_id_voter_identifier_key" ON "voting_tickets"("event_id", "voter_identifier");
ALTER TABLE "voting_tickets" ADD CONSTRAINT "voting_tickets_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The newest roll call decides. Seats that only an older one, a vote that did not open yet, or the newest vote has are added.
WITH "sources" AS (
    SELECT s.*, row_number() OVER (PARTITION BY s."event_id", s."type" = 'ROLL_CALL' ORDER BY s."created_at" DESC) AS "age"
    FROM "voting_sessions" s
    WHERE s."event_id" IS NOT NULL AND EXISTS (SELECT 1 FROM "voting_tickets" t WHERE t."session_id" = s."id")
), "ranked" AS (
    SELECT t."voter_identifier", t."label", t."weight", t."holder_user_id", t."holder_email", t."is_guest", t."created_at", s."event_id",
        max(t."weight") FILTER (WHERE s."is_weighted") OVER (PARTITION BY s."event_id", t."voter_identifier") AS "list_weight",
        row_number() OVER (PARTITION BY s."event_id", t."voter_identifier" ORDER BY s."type" = 'ROLL_CALL' DESC, s."created_at" DESC) AS "rank"
    FROM "voting_tickets" t
    JOIN "sources" s ON s."id" = t."session_id"
    WHERE s."type" = 'ROLL_CALL' OR s."age" = 1 OR (s."starts_at" IS NULL AND NOT s."results_published" AND s."archived_at" IS NULL)
)
INSERT INTO "voting_tickets" ("id", "event_id", "voter_identifier", "label", "weight", "holder_user_id", "holder_email", "is_guest", "created_at")
SELECT gen_random_uuid()::text, "event_id", "voter_identifier", "label", COALESCE("list_weight", "weight"), "holder_user_id", "holder_email", "is_guest", "created_at"
FROM "ranked" WHERE "rank" = 1;
ALTER TABLE "voting_tickets" ADD CONSTRAINT "voting_tickets_one_owner" CHECK (num_nonnulls("event_id", "session_id") = 1);
-- On the list of an event a country without Sections has no votes, but it still has one where votes are not weighted
ALTER TABLE "voting_tickets" DROP CONSTRAINT "voting_tickets_weight_check";
ALTER TABLE "voting_tickets" ADD CONSTRAINT "voting_tickets_weight_check" CHECK ("weight" <= 999999 AND ("weight" >= 1 OR ("weight" = 0 AND "event_id" IS NOT NULL)));

-- The history belongs to the seat on the list
UPDATE "ticket_holder_changes" c SET "ticket_id" = seat."id"
FROM "voting_tickets" t, "voting_sessions" s, "voting_tickets" seat
WHERE t."id" = c."ticket_id" AND s."id" = t."session_id" AND seat."event_id" = s."event_id" AND seat."voter_identifier" = t."voter_identifier";

-- The options are part of their ballot, and to abstain is always possible
ALTER TABLE "voting_ballots" ADD COLUMN "options" TEXT[];
UPDATE "voting_ballots" b SET "options" = ARRAY(
    SELECT o."label" FROM "voting_options" o WHERE o."ballot_id" = b."id" AND NOT o."is_abstain" ORDER BY o."sort_order", o."id");

-- One table for what was chosen: totals, or a row for each seat when everybody may know it
CREATE TABLE "votes" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "ballot_id" TEXT NOT NULL,
    "choice" INTEGER,
    "ticket_id" TEXT,
    "weight" BIGINT NOT NULL,
    CONSTRAINT "votes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "votes_weight_check" CHECK ("weight" >= 0)
);
WITH "choices" AS (
    SELECT o."id", CASE WHEN NOT o."is_abstain" THEN
        (row_number() OVER (PARTITION BY o."ballot_id", o."is_abstain" ORDER BY o."sort_order", o."id") - 1)::int END AS "choice"
    FROM "voting_options" o
)
INSERT INTO "votes" ("id", "session_id", "ballot_id", "choice", "ticket_id", "weight")
SELECT gen_random_uuid()::text, p."session_id", p."ballot_id", c."choice", p."ticket_id", t."weight"
FROM "voting_public_choices" p JOIN "choices" c ON c."id" = p."option_id" JOIN "voting_tickets" t ON t."id" = p."ticket_id"
UNION ALL
SELECT gen_random_uuid()::text, r."session_id", r."ballot_id", c."choice", NULL, r."total_weight"
FROM "voting_results" r JOIN "choices" c ON c."id" = r."option_id"
WHERE NOT EXISTS (SELECT 1 FROM "voting_public_choices" p WHERE p."ballot_id" = r."ballot_id");
DROP TABLE "voting_public_choices";
DROP TABLE "voting_results";
DROP TABLE "voting_options";
CREATE UNIQUE INDEX "votes_ballot_id_ticket_id_key" ON "votes"("ballot_id", "ticket_id");
-- One total for each choice, also for the abstentions
CREATE UNIQUE INDEX "votes_total_key" ON "votes"("ballot_id", "choice") NULLS NOT DISTINCT WHERE "ticket_id" IS NULL;
CREATE INDEX "votes_session_id_idx" ON "votes"("session_id");
CREATE INDEX "votes_ticket_id_idx" ON "votes"("ticket_id");
ALTER TABLE "votes" ADD CONSTRAINT "votes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "votes" ADD CONSTRAINT "votes_ballot_id_fkey" FOREIGN KEY ("ballot_id") REFERENCES "voting_ballots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "votes" ADD CONSTRAINT "votes_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "voting_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A roll call and a show of hands now open like a vote. What somebody wrote down already shows that it did.
UPDATE "voting_sessions" s SET "starts_at" = COALESCE(
    (SELECT min(t."present_at") FROM "voting_tickets" t WHERE t."session_id" = s."id"), s."published_at", s."created_at")
WHERE s."type" IN ('ROLL_CALL', 'IMMEDIATE') AND (s."results_published"
    OR EXISTS (SELECT 1 FROM "voting_tickets" t WHERE t."session_id" = s."id" AND t."present_at" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "votes" v WHERE v."session_id" = s."id" AND v."weight" > 0));
UPDATE "voting_sessions" SET "ends_at" = GREATEST("published_at", "starts_at")
WHERE "type" IN ('ROLL_CALL', 'IMMEDIATE') AND "results_published";
-- Until a vote of an event opens, its seats are those of the list
DELETE FROM "voting_tickets" t USING "voting_sessions" s
WHERE s."id" = t."session_id" AND s."event_id" IS NOT NULL AND s."starts_at" IS NULL AND NOT s."results_published";

-- Two permissions instead of eight. Scrutineers check votes and no longer run them.
INSERT INTO "permission_role_members" ("role_id", "user_id")
SELECT DISTINCT r."id", s."user_id" FROM "voting_scrutineers" s
JOIN "permission_roles" r ON r."id" = 'role-scrutineer'
JOIN "users" u ON u."id" = s."user_id" AND NOT u."is_admin"
ON CONFLICT DO NOTHING;
DROP TABLE "voting_helpers";
DROP TABLE "voting_scrutineers";
UPDATE "permission_roles" SET "permissions" = ARRAY(
        SELECT p FROM unnest("permissions") AS p WHERE p NOT LIKE 'voting.%'
    ) || CASE
        WHEN "id" <> 'role-scrutineer' AND "permissions" && ARRAY['voting.create', 'voting.setup', 'voting.run', 'voting.seats', 'voting.publish', 'voting.delete']
            THEN ARRAY['voting.view', 'voting.manage']
        WHEN "id" = 'role-scrutineer' OR 'voting.view' = ANY("permissions") THEN ARRAY['voting.view']
        ELSE ARRAY[]::text[]
    END
WHERE EXISTS (SELECT 1 FROM unnest("permissions") AS p WHERE p LIKE 'voting.%');
DELETE FROM "permission_roles" WHERE "id" = 'role-check-in' AND "permissions" = ARRAY[]::text[];
