-- A change that nobody accepted yet is no longer kept here, so every version has its moment.
ALTER TABLE "agenda_versions"
  DROP CONSTRAINT "agenda_versions_sent_has_moment",
  ALTER COLUMN "valid_from" SET NOT NULL;
