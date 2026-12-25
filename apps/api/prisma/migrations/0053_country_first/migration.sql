-- National Organisations take part in an assembly, so people are shown with their country (Statutes
-- 34.1). Only for new installations: what an administrator chose stays.
ALTER TABLE "app_configurations"
  ALTER COLUMN "users_origin_display" SET DEFAULT 'country',
  ALTER COLUMN "voting_entity_label" SET DEFAULT 'Country';
