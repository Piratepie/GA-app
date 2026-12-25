-- When a published topic opens for questions by itself. Emptied once it has opened.
ALTER TABLE "topics" ADD COLUMN "will_open_at" TIMESTAMPTZ(3);
