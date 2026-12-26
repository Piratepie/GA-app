-- The public copy of a document from an application, which has to disappear together with the original.
ALTER TABLE "media_files" ADD COLUMN "copy_of_id" TEXT;
CREATE INDEX "media_files_copy_of_id_idx" ON "media_files"("copy_of_id");
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_copy_of_id_fkey" FOREIGN KEY ("copy_of_id") REFERENCES "media_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The copies that already exist
UPDATE "media_files" AS copy SET "copy_of_id" = original."id"
FROM "applications" application
JOIN "application_attachments" document ON document."application_id" = application."id"
JOIN "media_files" original ON original."id" = document."media_file_id"
JOIN "topic_attachments" attachment
  ON attachment."topic_id" = application."promoted_topic_id"
  AND attachment."label" = document."expected_attachment_name"
WHERE copy."id" = attachment."media_file_id" AND copy."kind" = 'PUBLIC_ATTACHMENT'
  AND copy."owner_user_id" = original."owner_user_id" AND copy."size_bytes" = original."size_bytes";
