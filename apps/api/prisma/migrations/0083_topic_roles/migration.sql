-- Topics have three kinds of people: everybody takes part, scrutineers mark double questions
-- ('topics.review'), and the GA CT and administrators manage ('topics.manage').
UPDATE "permission_roles"
SET "permissions" = array_append("permissions", 'topics.review')
WHERE 'topics.moderate' = ANY ("permissions") OR "id" = 'role-scrutineer';

UPDATE "permission_roles"
SET "permissions" = array_remove(array_remove("permissions", 'topics.moderate'), 'topics.answer');

UPDATE "permission_roles"
SET "description" = 'Prepares, runs and publishes votes, and marks double questions. Cannot create or delete votes.'
WHERE "id" = 'role-scrutineer'
  AND "description" = 'Prepares, runs and publishes votes. Cannot create or delete them.';

-- Everybody can take part in every topic.
ALTER TABLE "topics" DROP COLUMN "roles_able_to_interact";

-- A scrutineer marks a double question at once, so nobody has to report and confirm it.
DROP TABLE "live_message_reports";
ALTER TABLE "live_messages" ADD COLUMN "duplicate_of_id" TEXT;
CREATE INDEX "live_messages_duplicate_of_id_idx" ON "live_messages"("duplicate_of_id");
ALTER TABLE "live_messages" ADD CONSTRAINT "live_messages_duplicate_of_id_fkey"
  FOREIGN KEY ("duplicate_of_id") REFERENCES "live_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
