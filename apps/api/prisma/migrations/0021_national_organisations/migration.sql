-- The members of the association, with the values that their voting weight depends on.
CREATE TABLE "national_organisations" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "section_count" INTEGER NOT NULL DEFAULT 0,
    "has_voting_right" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "national_organisations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "national_organisations_section_count_check" CHECK ("section_count" >= 0)
);

CREATE UNIQUE INDEX "national_organisations_code_key" ON "national_organisations"("code");
CREATE UNIQUE INDEX "national_organisations_name_key" ON "national_organisations"("name");
