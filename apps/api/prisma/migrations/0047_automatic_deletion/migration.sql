-- Old personal data is deleted unless somebody postpones it. Nothing goes before administrators
-- were told 30 days ahead, also where a period was set already.
ALTER TYPE "email_template_key" ADD VALUE 'notify-data-deletion';

UPDATE "app_configurations"
SET "personal_data_retention_months" =
  LEAST(GREATEST(COALESCE("personal_data_retention_months", 12), 6), 36);

ALTER TABLE "app_configurations"
  ALTER COLUMN "personal_data_retention_months" SET DEFAULT 12,
  ALTER COLUMN "personal_data_retention_months" SET NOT NULL,
  ADD COLUMN "voter_address_months" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "personal_data_deletion_from" TIMESTAMPTZ(3),
  ADD COLUMN "personal_data_notice_sent_at" TIMESTAMPTZ(3);
