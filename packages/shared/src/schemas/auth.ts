import { z } from 'zod';
import { USER_ROLES } from '../constants/index.js';
import { PERMISSIONS } from '../permissions/catalog.js';

export const UserRoleSchema = z.enum(USER_ROLES);

export const AuthUserSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  roles: z.array(z.string()),
  appRoles: z.array(UserRoleSchema),
  sectionCode: z.string(),
  section: z.string(),
  country: z.string(),
  origin: z.string(),
  avatarUrl: z.string().nullable(),
  isAdmin: z.boolean(),
  isDashboardManager: z.boolean(),
  isOpportunitiesManager: z.boolean(),
  isBanned: z.boolean(),
  /** Everything this account may do across the whole app, from all of its roles together. */
  permissions: z.array(z.enum(PERMISSIONS)),
  emailNotificationsEnabled: z.boolean(),
  preferredLocale: z.string().nullable(),
});

export type AuthUser = z.infer<typeof AuthUserSchema>;

export const UserListItemSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  country: z.string(),
  section: z.string(),
  isAdmin: z.boolean(),
  isDashboardManager: z.boolean(),
  isOpportunitiesManager: z.boolean(),
  isBanned: z.boolean(),
});

export type UserListItem = z.infer<typeof UserListItemSchema>;

export const UsersListResponseSchema = z.object({
  users: z.array(UserListItemSchema),
});

export const DevLoginRequestSchema = z.object({
  userId: z.string().trim().min(1),
});

export type DevLoginRequest = z.infer<typeof DevLoginRequestSchema>;

export const AuthProvidersSchema = z.object({
  casEnabled: z.boolean(),
  oauthEnabled: z.boolean(),
  devEnabled: z.boolean(),
  casLoginUrl: z.string(),
});

export type AuthProvidersResponse = z.infer<typeof AuthProvidersSchema>;
