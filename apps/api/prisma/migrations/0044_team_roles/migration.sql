-- For the badges of these teams. They allow nothing until an administrator chooses permissions.
INSERT INTO "permission_roles" ("id", "name", "description", "permissions") VALUES
  ('role-organising-committee', 'Organising Committee', 'The hosts of the assembly. Members get the badge of the Organising Committee.', ARRAY[]::TEXT[]),
  ('role-arbitration-board', 'Arbitration Board', 'Settles disputes and explains the rules. Members get the badge of the Arbitration Board.', ARRAY[]::TEXT[])
  ON CONFLICT DO NOTHING;
