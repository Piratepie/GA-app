-- An administrator confirmed that everybody with an ESN account may sign in
ALTER TABLE "app_configurations" ADD COLUMN "open_login_confirmed" BOOLEAN NOT NULL DEFAULT false;
