-- The label of all events of a linked Google Calendar, because Google does not say what is a deadline.
ALTER TABLE "google_calendars" ADD COLUMN "type" "calendar_entry_type" NOT NULL DEFAULT 'EVENT';
