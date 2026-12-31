-- A procedural question is a question in a topic. Asking for another agenda is a request about the agenda.
ALTER TABLE "posts" ADD COLUMN "is_procedural" BOOLEAN NOT NULL DEFAULT false,
    ADD CONSTRAINT "posts_procedural_is_question" CHECK (NOT "is_procedural" OR "kind" = 'QUESTION');

-- What people asked in a topic stays. Not what was about a person, because only the chair could see that.
INSERT INTO "posts" ("id", "topic_id", "kind", "is_procedural", "author_user_id", "summary", "text", "completed_at", "created_at", "updated_at")
SELECT m."id", i."topic_id", 'QUESTION', true, m."user_id",
    CASE m."kind" WHEN 'HOLD_VOTE' THEN 'Hold a vote' WHEN 'CLOSE_LIST' THEN 'Close the speakers'' list' ELSE 'Make the vote secret' END,
    m."text", m."closed_at", m."created_at", now()
FROM "motions" m JOIN "agenda_items" i ON i."id" = m."item_id"
WHERE m."kind" IN ('HOLD_VOTE', 'CLOSE_LIST', 'SECRET_VOTE') AND m."user_id" IS NOT NULL AND i."topic_id" IS NOT NULL;

INSERT INTO "agenda_amendments" ("id", "event_id", "user_id", "text", "status", "answer", "answered_at", "created_at")
SELECT m."id", m."event_id", m."user_id", m."text",
    (CASE m."status" WHEN 'ADOPTED' THEN 'ACCEPTED' WHEN 'REJECTED' THEN 'DECLINED' WHEN 'DISMISSED' THEN 'DECLINED' WHEN 'WITHDRAWN' THEN 'WITHDRAWN' ELSE 'SUBMITTED' END)::"agenda_amendment_status",
    CASE m."status" WHEN 'REJECTED' THEN 'The assembly rejected it.' WHEN 'DISMISSED' THEN 'The chair did not admit it.' ELSE '' END,
    m."closed_at", m."created_at"
FROM "motions" m WHERE m."kind" = 'CHANGE_AGENDA' AND m."user_id" IS NOT NULL;

-- The agenda before a change is now copied when the change is accepted, and no longer before that.
ALTER TABLE "agenda_versions" DROP CONSTRAINT "agenda_versions_motion_id_fkey";
DELETE FROM "agenda_versions" WHERE "kind" = 'BEFORE_CHANGE' AND "valid_from" IS NULL;
UPDATE "agenda_versions" SET "motion_id" = NULL WHERE "motion_id" NOT IN (SELECT "id" FROM "agenda_amendments");
ALTER TABLE "agenda_versions" RENAME COLUMN "motion_id" TO "amendment_id";
ALTER INDEX "agenda_versions_motion_id_key" RENAME TO "agenda_versions_amendment_id_key";
ALTER TABLE "agenda_versions" ADD CONSTRAINT "agenda_versions_amendment_id_fkey" FOREIGN KEY ("amendment_id") REFERENCES "agenda_amendments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP TABLE "motion_objections";
DROP TABLE "motions";
DROP TYPE "motion_kind";
DROP TYPE "motion_status";
