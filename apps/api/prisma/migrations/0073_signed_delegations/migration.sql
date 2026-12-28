ALTER TABLE "delegations"
  ADD COLUMN "signed_by_id" TEXT,
  ADD COLUMN "signed_at" TIMESTAMPTZ(3);
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_signed_by_id_fkey" FOREIGN KEY ("signed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "document_seal" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "private_key" TEXT NOT NULL,
  "certificate" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_seal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "document_seal_singleton_check" CHECK ("id" = 1)
);
