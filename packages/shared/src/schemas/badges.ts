import { z } from 'zod';

export const BadgeSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  isBuiltIn: z.boolean(),
  imageMediaId: z.string().nullable(),
  /** Always a path on this instance. */
  imageUrl: z.string(),
});
export type BadgeDto = z.infer<typeof BadgeSchema>;

export const BadgesListResponseSchema = z.object({ badges: z.array(BadgeSchema) });

/** Strict, so that nobody can choose an id and take the place of a built-in badge. */
export const SaveBadgeSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(500),
  imageMediaId: z.string().min(1).nullable().optional(),
});
export type SaveBadgeInput = z.infer<typeof SaveBadgeSchema>;

export const UserBadgeSchema = z.object({
  badgeId: z.string(),
  name: z.string(),
  description: z.string(),
  imageUrl: z.string(),
  earnedAt: z.string(),
  /** When the owner first opened the badge. Nobody else changes this by looking. */
  firstSeenAt: z.string().nullable(),
});
export type UserBadgeDto = z.infer<typeof UserBadgeSchema>;

export const UserBadgesResponseSchema = z.object({ badges: z.array(UserBadgeSchema) });
