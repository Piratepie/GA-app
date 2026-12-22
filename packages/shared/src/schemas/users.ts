import { z } from 'zod';

/** What every member may see about another member. */
export const UserSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  section: z.string(),
  country: z.string(),
  avatarUrl: z.string().nullable(),
});
export type UserSummaryDto = z.infer<typeof UserSummarySchema>;

export const UserSummariesResponseSchema = z.object({ users: z.array(UserSummarySchema) });

export const UpdatePreferencesSchema = z.object({
  emailNotificationsEnabled: z.boolean().optional(),
  preferredLocale: z.string().trim().min(2).max(10).nullable().optional(),
});
export type UpdatePreferencesInput = z.infer<typeof UpdatePreferencesSchema>;
