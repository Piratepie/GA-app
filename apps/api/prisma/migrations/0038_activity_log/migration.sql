-- Who did what in the app. Every entry holds the hash of the one before it, so a change or a gap
-- shows. See "Activity log" in docs/architecture.md.
CREATE TYPE "activity_actor_kind" AS ENUM ('ADMIN', 'ROLE', 'MEMBER', 'SYSTEM');

CREATE TABLE "activity_log" (
    "seq" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "action" TEXT NOT NULL,
    "actor_kind" "activity_actor_kind" NOT NULL,
    "actor_id" TEXT,
    "actor_salt" TEXT,
    "actor_hash" TEXT NOT NULL,
    "target_id" TEXT,
    "details" TEXT,
    "details_salt" TEXT,
    "details_hash" TEXT NOT NULL,
    "previous_hash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "activity_log_pkey" PRIMARY KEY ("seq")
);
CREATE UNIQUE INDEX "activity_log_hash_key" ON "activity_log"("hash");
CREATE INDEX "activity_log_at_idx" ON "activity_log"("at");
CREATE INDEX "activity_log_actor_id_idx" ON "activity_log"("actor_id");
CREATE INDEX "activity_log_action_target_id_idx" ON "activity_log"("action", "target_id");

-- The only change allowed is taking out personal data: who it was, or the details. The hashes of
-- those stay, so the entry still fits in the chain and shows that something was taken out.
CREATE FUNCTION "protect_activity_log"() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF ROW(NEW."seq", NEW."at", NEW."action", NEW."actor_kind", NEW."actor_hash", NEW."target_id",
               NEW."details_hash", NEW."previous_hash", NEW."hash")
           IS NOT DISTINCT FROM
           ROW(OLD."seq", OLD."at", OLD."action", OLD."actor_kind", OLD."actor_hash", OLD."target_id",
               OLD."details_hash", OLD."previous_hash", OLD."hash")
           AND (ROW(NEW."actor_id", NEW."actor_salt") IS NOT DISTINCT FROM ROW(OLD."actor_id", OLD."actor_salt")
                OR (NEW."actor_id" IS NULL AND NEW."actor_salt" IS NULL))
           AND (ROW(NEW."details", NEW."details_salt") IS NOT DISTINCT FROM ROW(OLD."details", OLD."details_salt")
                OR (NEW."details" IS NULL AND NEW."details_salt" IS NULL))
        THEN
            RETURN NEW;
        END IF;
    END IF;
    RAISE EXCEPTION 'The activity log cannot be changed';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "activity_log_no_change" BEFORE UPDATE OR DELETE ON "activity_log"
    FOR EACH ROW EXECUTE FUNCTION "protect_activity_log"();
CREATE TRIGGER "activity_log_no_truncate" BEFORE TRUNCATE ON "activity_log"
    FOR EACH STATEMENT EXECUTE FUNCTION "protect_activity_log"();

-- Months after which names and details are taken out of the log.
ALTER TABLE "app_configurations" ADD COLUMN "activity_log_months" INTEGER NOT NULL DEFAULT 36;

-- Oversight is what the Audit Commission is for.
UPDATE "permission_roles" SET "permissions" = array_append("permissions", 'activity.view')
WHERE "id" = 'role-audit-commission' AND NOT ('activity.view' = ANY("permissions"));
