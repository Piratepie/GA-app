ALTER TABLE "app_configurations" ADD COLUMN "hide_agenda" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "speaker_request_type" AS ENUM ('SPEAK', 'RESPONSE', 'PROCEDURAL');

CREATE TABLE "agenda_items" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "sort_order" INTEGER NOT NULL,
    "starts_at" TIMESTAMPTZ(3),
    "minutes" INTEGER,
    "done_at" TIMESTAMPTZ(3),
    "topic_id" TEXT,
    "voting_session_id" TEXT,

    CONSTRAINT "agenda_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "agenda_items_event_id_sort_order_idx" ON "agenda_items"("event_id", "sort_order");

-- What the plenary of one event is doing now.
CREATE TABLE "agendas" (
    "event_id" TEXT NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "is_list_open" BOOLEAN NOT NULL DEFAULT true,
    "speaking_seconds" INTEGER,
    "current_item_id" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "agendas_pkey" PRIMARY KEY ("event_id")
);
CREATE UNIQUE INDEX "agendas_current_item_id_key" ON "agendas"("current_item_id");

CREATE TABLE "speaker_requests" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "type" "speaker_request_type" NOT NULL,
    "user_id" TEXT,
    "guest_name" TEXT,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "called_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "speaker_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "speaker_requests_item_id_finished_at_idx" ON "speaker_requests"("item_id", "finished_at");
CREATE INDEX "speaker_requests_user_id_idx" ON "speaker_requests"("user_id");

ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_voting_session_id_fkey" FOREIGN KEY ("voting_session_id") REFERENCES "voting_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agendas" ADD CONSTRAINT "agendas_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agendas" ADD CONSTRAINT "agendas_current_item_id_fkey" FOREIGN KEY ("current_item_id") REFERENCES "agenda_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "speaker_requests" ADD CONSTRAINT "speaker_requests_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "agenda_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "speaker_requests" ADD CONSTRAINT "speaker_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The chair leads the agenda. Administrators may have deleted this role already.
UPDATE "permission_roles" SET "permissions" = array_append("permissions", 'agenda.manage') WHERE "id" = 'role-chairing-team';
