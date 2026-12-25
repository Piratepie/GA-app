-- The GA Chairing Team runs the app, so its members are administrators for as long as ESN Accounts
-- says that they are in the team. An organisation with another team can switch this off.
ALTER TABLE "app_configurations" ADD COLUMN "ga_ct_are_administrators" BOOLEAN NOT NULL DEFAULT true;

-- The International Board administers nothing. It keeps two tasks, which it has at once: its own
-- open calls and the calendar. Statutory calls, such as for candidates, are for the GA CT. This also changes a role that an administrator edited, on purpose.
UPDATE "permission_roles"
SET "permissions" = ARRAY['opportunities.create', 'calendar.manage'],
    "esn_roles" = ARRAY['INTERNATIONAL_BOARD'],
    "description" = 'Publishes its own open calls, decides on the applications for them, and keeps the calendar.'
WHERE "id" = 'role-international-board';
