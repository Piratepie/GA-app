CREATE TABLE "regions" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "regions_name_key" ON "regions"("name");

CREATE TABLE "region_organisations" (
    "code" TEXT NOT NULL,
    "region_id" TEXT NOT NULL,

    CONSTRAINT "region_organisations_pkey" PRIMARY KEY ("code")
);
CREATE INDEX "region_organisations_region_id_idx" ON "region_organisations"("region_id");

CREATE TABLE "region_coordinators" (
    "region_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "region_coordinators_pkey" PRIMARY KEY ("region_id", "user_id")
);
CREATE INDEX "region_coordinators_user_id_idx" ON "region_coordinators"("user_id");

ALTER TABLE "region_organisations" ADD CONSTRAINT "region_organisations_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "region_coordinators" ADD CONSTRAINT "region_coordinators_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "region_coordinators" ADD CONSTRAINT "region_coordinators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The regions of ESN to start with. Administrators can change them.
INSERT INTO "regions" ("id", "name", "updated_at") VALUES
    ('region-cep', 'Central European Platform (CEP)', NOW()),
    ('region-nep', 'Northern European Platform (NEP)', NOW()),
    ('region-seep', 'South Eastern European Platform (SEEP)', NOW()),
    ('region-swep', 'South Western European Platform (SWEP)', NOW()),
    ('region-wep', 'Western European Platform (WEP)', NOW());

-- Both GB and UK, because either can be in the section codes of the United Kingdom.
INSERT INTO "region_organisations" ("region_id", "code")
SELECT "region_id", unnest("codes") FROM (VALUES
    ('region-cep', '{AT,HR,CZ,HU,PL,SK,SI,UA}'::TEXT[]),
    ('region-nep', '{DK,EE,FI,IS,LV,LT,SE,NO}'),
    ('region-seep', '{AL,AM,AZ,BA,BG,CY,GE,GR,JO,KZ,MD,ME,RO,RS,TR}'),
    ('region-swep', '{FR,IT,MT,PT,ES}'),
    ('region-wep', '{BE,DE,IE,LI,LU,NL,CH,GB,UK}')
) AS "start" ("region_id", "codes");
