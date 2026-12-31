-- Written questions, answers and live messages are the same thing: something somebody posts in a
-- topic. Every row keeps its id, so that links keep working.
CREATE TYPE "post_kind" AS ENUM ('QUESTION', 'ANSWER', 'APPRECIATION');

CREATE TABLE "posts" (
    "id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "kind" "post_kind" NOT NULL,
    "parent_id" TEXT,
    "author_user_id" TEXT NOT NULL,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "summary" VARCHAR(100),
    "text" TEXT NOT NULL DEFAULT '',
    "discussed_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "same_as_id" TEXT,
    "search_vector" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('english'::regconfig, coalesce("summary", '')), 'A') ||
        setweight(to_tsvector('simple'::regconfig, coalesce("summary", '')), 'A') ||
        setweight(to_tsvector('english'::regconfig, coalesce("text", '')), 'B') ||
        setweight(to_tsvector('simple'::regconfig, coalesce("text", '')), 'B')
    ) STORED,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "posts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "posts_answer_has_question" CHECK (("kind" = 'ANSWER') = ("parent_id" IS NOT NULL)),
    CONSTRAINT "posts_question_has_summary" CHECK ("kind" <> 'QUESTION' OR "summary" IS NOT NULL)
);

INSERT INTO "posts" ("id", "topic_id", "kind", "author_user_id", "summary", "text", "created_at", "updated_at")
SELECT "id", "topic_id", 'QUESTION', "author_user_id", "summary", "text", "created_at", "updated_at"
FROM "questions";

INSERT INTO "posts" ("id", "topic_id", "kind", "parent_id", "author_user_id", "text", "created_at", "updated_at")
SELECT a."id", q."topic_id", 'ANSWER', q."id", a."author_user_id", a."text", a."created_at", a."updated_at"
FROM "answers" a JOIN "questions" q ON q."id" = a."question_id";

INSERT INTO "posts" ("id", "topic_id", "kind", "author_user_id", "is_anonymous", "summary", "text",
    "discussed_at", "completed_at", "same_as_id", "created_at", "updated_at")
SELECT "id", "topic_id", "type"::text::"post_kind", "author_user_id", "is_anonymous",
    CASE WHEN "type" = 'QUESTION' THEN coalesce("summary", '') ELSE "summary" END, "text",
    "discussed_at", "completed_at", coalesce("duplicate_of_id", "answered_by_question_id"), "created_at", "created_at"
FROM "live_messages";

CREATE INDEX "posts_topic_id_kind_created_at_idx" ON "posts"("topic_id", "kind", "created_at" DESC);
CREATE INDEX "posts_parent_id_created_at_idx" ON "posts"("parent_id", "created_at");
CREATE INDEX "posts_author_user_id_idx" ON "posts"("author_user_id");
CREATE INDEX "posts_same_as_id_idx" ON "posts"("same_as_id");
CREATE INDEX "posts_search_vector_gin_idx" ON "posts" USING GIN ("search_vector");
ALTER TABLE "posts" ADD CONSTRAINT "posts_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "posts" ADD CONSTRAINT "posts_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "posts" ADD CONSTRAINT "posts_same_as_id_fkey" FOREIGN KEY ("same_as_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "reactions" (
    "post_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reactions_pkey" PRIMARY KEY ("post_id", "user_id")
);

INSERT INTO "reactions" ("post_id", "user_id", "created_at")
SELECT "question_id", "user_id", "created_at" FROM "question_upvotes"
UNION ALL SELECT "answer_id", "user_id", "created_at" FROM "answer_claps"
UNION ALL SELECT "message_id", "user_id", "created_at" FROM "live_message_upvotes";

CREATE INDEX "reactions_user_id_idx" ON "reactions"("user_id");
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP TABLE "live_message_upvotes", "answer_claps", "question_upvotes", "live_messages", "answers", "questions";
DROP TYPE "live_message_type";

-- Copies of agendas from the past. The agenda as it is now stays in "agenda_items", untouched.
CREATE TYPE "agenda_version_kind" AS ENUM ('PROVISIONAL', 'FINAL', 'BEFORE_CHANGE');

CREATE TABLE "agenda_versions" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "kind" "agenda_version_kind" NOT NULL,
    "items" JSONB NOT NULL,
    "motion_id" TEXT,
    "reason" TEXT,
    "valid_from" TIMESTAMPTZ(3),
    CONSTRAINT "agenda_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agenda_versions_sent_has_moment" CHECK ("kind" = 'BEFORE_CHANGE' OR "valid_from" IS NOT NULL)
);

INSERT INTO "agenda_versions" ("id", "event_id", "kind", "items", "valid_from")
SELECT "id", "event_id", "stage"::text::"agenda_version_kind", "items", "published_at" FROM "agenda_publications";

INSERT INTO "agenda_versions" ("id", "event_id", "kind", "items", "motion_id", "reason", "valid_from")
SELECT "id", "event_id", 'BEFORE_CHANGE', "items_before", "motion_id", "reason", "adopted_at" FROM "agenda_changes";

CREATE UNIQUE INDEX "agenda_versions_motion_id_key" ON "agenda_versions"("motion_id");
CREATE INDEX "agenda_versions_event_id_valid_from_idx" ON "agenda_versions"("event_id", "valid_from");
ALTER TABLE "agenda_versions" ADD CONSTRAINT "agenda_versions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agenda_versions" ADD CONSTRAINT "agenda_versions_motion_id_fkey" FOREIGN KEY ("motion_id") REFERENCES "motions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP TABLE "agenda_changes", "agenda_publications";
DROP TYPE "AgendaStage";
