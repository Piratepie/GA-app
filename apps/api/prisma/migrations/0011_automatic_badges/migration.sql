-- Only used for built-in badges that the app can give by itself. No goal means the default.
ALTER TABLE "badges" ADD COLUMN "goal" INTEGER;
ALTER TABLE "badges" ADD COLUMN "is_automatic" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "badges" ADD CONSTRAINT "badges_goal_check" CHECK ("goal" > 0);
