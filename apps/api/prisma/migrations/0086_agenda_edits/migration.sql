-- Every edit by the team is kept as well, with who made it, so that they can look back and restore.
ALTER TYPE "agenda_version_kind" ADD VALUE 'EDITED';
ALTER TABLE "agenda_versions" ADD COLUMN "editor_id" TEXT;
ALTER TABLE "agenda_versions" ADD CONSTRAINT "agenda_versions_editor_id_fkey" FOREIGN KEY ("editor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "agenda_versions_editor_id_idx" ON "agenda_versions"("editor_id");
