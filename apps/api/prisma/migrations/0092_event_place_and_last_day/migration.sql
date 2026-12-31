-- The letter with which an organisation delegates its vote names the place and all days.
ALTER TABLE "ga_events"
  ADD COLUMN "ends_on" DATE,
  ADD COLUMN "place" TEXT,
  ADD CONSTRAINT "ga_events_ends_after_start" CHECK ("ends_on" >= "starts_on");
