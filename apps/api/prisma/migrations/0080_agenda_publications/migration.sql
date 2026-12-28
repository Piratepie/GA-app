CREATE TYPE "AgendaStage" AS ENUM ('PROVISIONAL', 'FINAL');

CREATE TABLE "agenda_publications" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "stage" "AgendaStage" NOT NULL,
    "items" JSONB NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agenda_publications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "agenda_publications_event_id_published_at_idx" ON "agenda_publications"("event_id", "published_at");

ALTER TABLE "agenda_publications" ADD CONSTRAINT "agenda_publications_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
