-- When the chair last made it the current item. Items of earlier assemblies do not have it.
ALTER TABLE "agenda_items" ADD COLUMN "started_at" TIMESTAMPTZ(3);
