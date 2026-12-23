import { z } from 'zod';
import { PERMISSIONS, SESSION_PERMISSIONS } from '../permissions/catalog.js';
import { UserRoleSchema } from './auth.js';

export const PermissionSchema = z.enum(PERMISSIONS);
export const SessionPermissionSchema = z.enum(SESSION_PERMISSIONS);

export const PermissionRoleSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  /** Can be empty: a role such as Organising Committee is there for its badge. */
  permissions: z.array(PermissionSchema),
  /** Everybody with one of these ESN roles has this role, without being listed as a member. */
  esnRoles: z.array(UserRoleSchema),
  members: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type PermissionRoleDto = z.infer<typeof PermissionRoleSchema>;

export const PermissionRolesResponseSchema = z.object({ roles: z.array(PermissionRoleSchema) });

/** Roles that mean something for a single vote, to choose from in its settings. */
export const VotingRolesResponseSchema = z.object({
  roles: z.array(
    z.object({ id: z.string(), name: z.string(), permissions: z.array(SessionPermissionSchema) }),
  ),
});
export type VotingRolesDto = z.infer<typeof VotingRolesResponseSchema>;

const unique = <T>(values: T[]): T[] => [...new Set(values)];

export const SavePermissionRoleSchema = z.object({
  name: z.string().trim().min(1, 'Role name is required').max(80),
  description: z.string().trim().max(500).default(''),
  permissions: z.array(PermissionSchema).transform(unique),
  esnRoles: z.array(UserRoleSchema).default([]).transform(unique),
  members: z
    .array(z.string().trim().toLowerCase().min(1).max(120))
    .max(500)
    .default([])
    .transform(unique),
});
export type SavePermissionRoleInput = z.infer<typeof SavePermissionRoleSchema>;
