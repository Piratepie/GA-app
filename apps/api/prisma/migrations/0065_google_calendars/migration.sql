-- Google Calendars whose events show in the calendar of the app.
CREATE TABLE "google_calendars" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "refreshed_at" TIMESTAMPTZ(3) NOT NULL,
    "problem" TEXT,
    "content_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_calendars_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "google_calendars_path_key" ON "google_calendars"("path");

CREATE TABLE "google_calendar_events" (
    "id" TEXT NOT NULL,
    "calendar_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3),
    "is_all_day" BOOLEAN NOT NULL,

    CONSTRAINT "google_calendar_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "google_calendar_events_starts_at_idx" ON "google_calendar_events"("starts_at");
CREATE INDEX "google_calendar_events_calendar_id_idx" ON "google_calendar_events"("calendar_id");
ALTER TABLE "google_calendar_events" ADD CONSTRAINT "google_calendar_events_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "google_calendars"("id") ON DELETE CASCADE ON UPDATE CASCADE;
