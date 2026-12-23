-- Which National Organisation is asked first during an event, picked at random (Statutes 38.7a).
-- A new pick is a new row, so that nobody can pick again unnoticed.
CREATE TABLE "starting_organisation_picks" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organisations" JSONB NOT NULL,
    "reason" TEXT,
    "picked_by_user_id" TEXT,
    "picked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "starting_organisation_picks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "starting_organisation_picks_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "starting_organisation_picks_picked_by_user_id_fkey" FOREIGN KEY ("picked_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "starting_organisation_picks_event_id_picked_at_idx" ON "starting_organisation_picks"("event_id", "picked_at");
