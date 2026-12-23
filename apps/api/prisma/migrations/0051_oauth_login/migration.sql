-- The number or code that ESN Accounts gives a person in its OAuth login. Unlike the username it
-- never changes. NULL until somebody signs in that way for the first time.
ALTER TABLE "users" ADD COLUMN "oauth_subject" TEXT;
CREATE UNIQUE INDEX "users_oauth_subject_key" ON "users"("oauth_subject");
