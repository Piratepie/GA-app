-- People ask in the topic of an item now, so the speakers' list and all that hangs on it goes.
DROP TABLE "speaker_requests";
DROP TYPE "speaker_request_type";
DROP TYPE "speaker_kind";
ALTER TABLE "agendas" DROP COLUMN "is_list_open", DROP COLUMN "speaking_seconds";

UPDATE "app_configurations" SET "ga_rules" = "ga_rules" - 'speakingSeconds' WHERE "ga_rules" ? 'speakingSeconds';

DELETE FROM "notifications" WHERE "event" LIKE 'speaking.%';
UPDATE "users" SET "muted_notifications" = array_remove("muted_notifications", 'speaking') WHERE 'speaking' = ANY("muted_notifications");

-- Nobody can earn these any more. Who had one loses it with the badge.
DELETE FROM "badges" WHERE "id" IN ('FIRST_SPEECH', 'MIC_CATCHER') AND "is_built_in";
