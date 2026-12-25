-- Statutes 34.4 give the right to propose to the delegates of an event, not to a whole national
-- board. Confirmed delegates now have it by themselves, so the ready-made role is only for the
-- others. A role that an administrator changed stays as it is.
UPDATE "permission_roles"
SET "esn_roles" = ARRAY['INTERNATIONAL_BOARD', 'INTERNATIONAL_GA_CT'],
    "description" = 'Makes procedural proposals during the assembly, and objects to them. Confirmed delegates can always do this.'
WHERE "id" = 'role-right-to-propose'
  AND "esn_roles" = ARRAY['INTERNATIONAL_BOARD', 'INTERNATIONAL_GA_CT', 'NATIONAL_BOARD']
  AND "permissions" = ARRAY['agenda.propose']
  AND "description" = 'Makes procedural proposals during the assembly, and objects to them.';
