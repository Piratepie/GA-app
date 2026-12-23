-- Announcements become news articles with an author, drafts, and one or more at the top of the list.
ALTER TABLE "communications" ADD COLUMN "author_name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "communications" ADD COLUMN "is_pinned" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "communications" ADD COLUMN "is_draft" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "communications" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, coalesce("name", '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("name", '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce("brief", '') || ' ' || coalesce("content", '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("brief", '') || ' ' || coalesce("content", '')), 'B')
) STORED;
CREATE INDEX "communications_search_vector_gin_idx" ON "communications" USING GIN ("search_vector");

-- "dashboard.manage" still includes it. Administrators may have changed or deleted this role already.
UPDATE "permission_roles" SET "permissions" = array_append("permissions", 'news.manage') WHERE "id" = 'role-chairing-team';
