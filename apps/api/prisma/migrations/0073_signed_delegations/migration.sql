ALTER TYPE "email_template_key" ADD VALUE 'notify-proxy-asked';
CREATE TYPE "proxy_answer" AS ENUM ('ACCEPTED', 'DECLINED');

ALTER TABLE "delegations"
  ADD COLUMN "signed_by_id" TEXT,
  ADD COLUMN "signed_at" TIMESTAMPTZ(3),
  ADD COLUMN "proxy_answer" "proxy_answer",
  ADD COLUMN "proxy_answered_by_id" TEXT,
  ADD COLUMN "proxy_answered_at" TIMESTAMPTZ(3);
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_signed_by_id_fkey" FOREIGN KEY ("signed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_proxy_answered_by_id_fkey" FOREIGN KEY ("proxy_answered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Nobody was asked before, so a proxy that the team confirmed already keeps counting.
UPDATE "delegations" SET "proxy_answer" = 'ACCEPTED'
WHERE "status" = 'CONFIRMED' AND ("proxy_organisation_id" IS NOT NULL OR "proxy_user_id" IS NOT NULL);

CREATE TABLE "document_seal" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "private_key" TEXT NOT NULL,
  "certificate" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_seal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "document_seal_singleton_check" CHECK ("id" = 1)
);
