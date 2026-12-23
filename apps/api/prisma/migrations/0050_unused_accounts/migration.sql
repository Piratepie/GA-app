-- Accounts that nobody uses are removed, 30 days after an e-mail about it
ALTER TYPE "email_template_key" ADD VALUE 'notify-account-removal';

ALTER TABLE "app_configurations" ADD COLUMN "unused_account_months" INTEGER DEFAULT 36;
ALTER TABLE "users" ADD COLUMN "removal_notice_sent_at" TIMESTAMPTZ(3);
