-- The personal address with which somebody sees the calendar of the app in their own calendar.
CREATE TABLE "calendar_subscriptions" (
    "user_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_subscriptions_pkey" PRIMARY KEY ("user_id")
);
CREATE UNIQUE INDEX "calendar_subscriptions_token_key" ON "calendar_subscriptions"("token");
ALTER TABLE "calendar_subscriptions" ADD CONSTRAINT "calendar_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
