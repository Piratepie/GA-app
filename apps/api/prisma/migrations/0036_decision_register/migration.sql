CREATE TYPE "decision_kind" AS ENUM ('STATUTES', 'INTERNAL_RULES', 'ELECTION', 'OTHER');

-- How the ballot of a published vote is shown in the register of decisions.
ALTER TABLE "voting_ballots" ADD COLUMN "decision_kind" "decision_kind" NOT NULL DEFAULT 'OTHER';
ALTER TABLE "voting_ballots" ADD COLUMN "in_register" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "past_decisions" (
    "id" TEXT NOT NULL,
    "decided_on" DATE NOT NULL,
    "assembly" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "decision_kind" NOT NULL DEFAULT 'OTHER',
    "outcome" "proposal_outcome",
    "result" TEXT NOT NULL DEFAULT '',
    "in_favour" INTEGER,
    "against" INTEGER,
    "abstentions" INTEGER,
    "text" TEXT NOT NULL DEFAULT '',
    "source_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "past_decisions_pkey" PRIMARY KEY ("id")
);
-- The same decision is not imported twice.
CREATE UNIQUE INDEX "past_decisions_decided_on_assembly_title_key" ON "past_decisions"("decided_on", "assembly", "title");

-- Administrators may have changed or deleted this role already.
UPDATE "permission_roles" SET "permissions" = array_append("permissions", 'decisions.manage') WHERE "id" = 'role-chairing-team';
