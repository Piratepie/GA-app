-- What people should know about an item: an explanation and links, as rich text.
ALTER TABLE "agenda_items" ADD COLUMN "context" TEXT NOT NULL DEFAULT '';
