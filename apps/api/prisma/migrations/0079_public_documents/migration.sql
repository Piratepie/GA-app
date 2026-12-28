-- Nobody told earlier applicants which documents can become public, so those all stay private.
ALTER TABLE "application_attachments" ADD COLUMN "is_public" BOOLEAN NOT NULL DEFAULT false;
