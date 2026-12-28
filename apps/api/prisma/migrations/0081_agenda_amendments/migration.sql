CREATE TYPE "agenda_amendment_status" AS ENUM ('SUBMITTED', 'ACCEPTED', 'DECLINED');

CREATE TABLE "agenda_amendments" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "item_id" TEXT,
    "item_title" TEXT,
    "user_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "agenda_amendment_status" NOT NULL DEFAULT 'SUBMITTED',
    "answer" TEXT NOT NULL DEFAULT '',
    "answered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agenda_amendments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "agenda_amendments_event_id_created_at_idx" ON "agenda_amendments"("event_id", "created_at");
CREATE INDEX "agenda_amendments_item_id_idx" ON "agenda_amendments"("item_id");
CREATE INDEX "agenda_amendments_user_id_idx" ON "agenda_amendments"("user_id");

ALTER TABLE "agenda_amendments" ADD CONSTRAINT "agenda_amendments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agenda_amendments" ADD CONSTRAINT "agenda_amendments_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "agenda_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agenda_amendments" ADD CONSTRAINT "agenda_amendments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
