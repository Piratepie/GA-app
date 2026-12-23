ALTER TABLE "live_messages" ADD COLUMN "answered_by_question_id" TEXT;
CREATE INDEX "live_messages_answered_by_question_id_idx" ON "live_messages"("answered_by_question_id");
ALTER TABLE "live_messages" ADD CONSTRAINT "live_messages_answered_by_question_id_fkey" FOREIGN KEY ("answered_by_question_id") REFERENCES "questions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "live_message_reports" (
    "id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "reporter_user_id" TEXT NOT NULL,
    "question_id" TEXT,
    "note" VARCHAR(300) NOT NULL DEFAULT '',
    "dismissed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_message_reports_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "live_message_reports_message_id_reporter_user_id_key" ON "live_message_reports"("message_id", "reporter_user_id");
CREATE INDEX "live_message_reports_reporter_user_id_idx" ON "live_message_reports"("reporter_user_id");
CREATE INDEX "live_message_reports_question_id_idx" ON "live_message_reports"("question_id");

ALTER TABLE "live_message_reports" ADD CONSTRAINT "live_message_reports_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "live_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_message_reports" ADD CONSTRAINT "live_message_reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_message_reports" ADD CONSTRAINT "live_message_reports_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
