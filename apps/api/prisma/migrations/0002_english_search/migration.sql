-- Search with English stemming ("sustainable" finds "sustainability") next to the exact words, so
-- names and texts in other languages stay findable.
ALTER TABLE "topics" DROP COLUMN "search_vector";
ALTER TABLE "topics" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, coalesce("name", '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("name", '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce("content", '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("content", '')), 'B')
) STORED;
CREATE INDEX "topics_search_vector_gin_idx" ON "topics" USING GIN ("search_vector");

ALTER TABLE "questions" DROP COLUMN "search_vector";
ALTER TABLE "questions" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, coalesce("summary", '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("summary", '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce("text", '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("text", '')), 'B')
) STORED;
CREATE INDEX "questions_search_vector_gin_idx" ON "questions" USING GIN ("search_vector");

ALTER TABLE "opportunities" DROP COLUMN "search_vector";
ALTER TABLE "opportunities" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, coalesce("name", '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("name", '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce("content", '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("content", '')), 'B')
) STORED;
CREATE INDEX "opportunities_search_vector_gin_idx" ON "opportunities" USING GIN ("search_vector");
