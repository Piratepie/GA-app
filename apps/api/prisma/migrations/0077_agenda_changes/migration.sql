CREATE TABLE "agenda_changes" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "motion_id" TEXT,
    "reason" TEXT NOT NULL,
    "items_before" JSONB NOT NULL,
    "adopted_at" TIMESTAMPTZ(3),

    CONSTRAINT "agenda_changes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "agenda_changes_motion_id_key" ON "agenda_changes"("motion_id");
CREATE INDEX "agenda_changes_event_id_adopted_at_idx" ON "agenda_changes"("event_id", "adopted_at");

ALTER TABLE "agenda_changes" ADD CONSTRAINT "agenda_changes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agenda_changes" ADD CONSTRAINT "agenda_changes_motion_id_fkey" FOREIGN KEY ("motion_id") REFERENCES "motions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
