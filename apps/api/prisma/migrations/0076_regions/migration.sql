CREATE TABLE "regions" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "regions_name_key" ON "regions"("name");

CREATE TABLE "region_coordinators" (
    "region_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "region_coordinators_pkey" PRIMARY KEY ("region_id", "user_id")
);
CREATE INDEX "region_coordinators_user_id_idx" ON "region_coordinators"("user_id");

ALTER TABLE "national_organisations" ADD COLUMN "region_id" TEXT;

ALTER TABLE "national_organisations" ADD CONSTRAINT "national_organisations_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "region_coordinators" ADD CONSTRAINT "region_coordinators_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "region_coordinators" ADD CONSTRAINT "region_coordinators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
