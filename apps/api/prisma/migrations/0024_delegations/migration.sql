ALTER TYPE "email_template_key" ADD VALUE 'notify-delegation-reviewed';

CREATE TYPE "delegation_status" AS ENUM ('SUBMITTED', 'RETURNED', 'CONFIRMED');

CREATE TABLE "delegations" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "organisation_id" TEXT NOT NULL,
    "status" "delegation_status" NOT NULL DEFAULT 'SUBMITTED',
    "voting_delegate_id" TEXT,
    "proxy_organisation_id" TEXT,
    "proxy_user_id" TEXT,
    "document_id" TEXT,
    "review_note" TEXT,
    "submitted_by_id" TEXT,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "delegations_pkey" PRIMARY KEY ("id"),
    -- None at all is possible, because the account of a member can be deleted.
    CONSTRAINT "delegations_one_voter" CHECK (num_nonnulls("voting_delegate_id", "proxy_organisation_id", "proxy_user_id") <= 1),
    CONSTRAINT "delegations_no_proxy_to_itself" CHECK ("proxy_organisation_id" <> "organisation_id")
);
CREATE UNIQUE INDEX "delegations_event_id_organisation_id_key" ON "delegations"("event_id", "organisation_id");

CREATE TABLE "delegation_members" (
    "delegation_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "delegation_members_pkey" PRIMARY KEY ("delegation_id", "user_id")
);
CREATE INDEX "delegation_members_user_id_idx" ON "delegation_members"("user_id");

ALTER TABLE "delegations" ADD CONSTRAINT "delegations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "national_organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_voting_delegate_id_fkey" FOREIGN KEY ("voting_delegate_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_proxy_organisation_id_fkey" FOREIGN KEY ("proxy_organisation_id") REFERENCES "national_organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_proxy_user_id_fkey" FOREIGN KEY ("proxy_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "media_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "delegation_members" ADD CONSTRAINT "delegation_members_delegation_id_fkey" FOREIGN KEY ("delegation_id") REFERENCES "delegations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delegation_members" ADD CONSTRAINT "delegation_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Administrators may have changed or deleted these roles already.
UPDATE "permission_roles" SET "permissions" = array_append("permissions", 'delegations.manage') WHERE "id" = 'role-chairing-team';
-- Statutes 34.1: each National Organisation names its own delegates. This role works at once,
-- because the GA CT checks everything before it counts.
INSERT INTO "permission_roles" ("id", "name", "description", "permissions", "esn_roles") VALUES
  ('role-registering-boards', 'National boards', 'Registers the delegates, the Voting Delegate or a proxy of their own National Organisation.',
   ARRAY['delegations.submit'], ARRAY['NATIONAL_BOARD'])
  ON CONFLICT DO NOTHING;
