-- The voting weights as published for one assembly (Statutes 38.3).
CREATE TABLE "published_voting_weights" (
    "event_id" TEXT NOT NULL,
    "reference_date" DATE NOT NULL,
    "rows" JSONB NOT NULL,
    "published_by_id" TEXT,
    "published_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "published_voting_weights_pkey" PRIMARY KEY ("event_id")
);

CREATE INDEX "published_voting_weights_published_by_id_idx" ON "published_voting_weights"("published_by_id");

ALTER TABLE "published_voting_weights" ADD CONSTRAINT "published_voting_weights_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "published_voting_weights" ADD CONSTRAINT "published_voting_weights_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
