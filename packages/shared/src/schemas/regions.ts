import { z } from 'zod';
import { MAX_NATIONAL_ORGANISATIONS } from '../constants/index.js';
import { unique } from './common.js';
import { OrganisationCodeSchema } from './national-organisations.js';
import { usernameList } from './users.js';

/** Some National Organisations together, with the people who support them. */
export const RegionSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** The codes of its National Organisations, also of those that are not in the list yet. */
  organisationCodes: z.array(z.string()),
  coordinators: z.array(z.object({ id: z.string(), name: z.string() })),
  updatedAt: z.string(),
});
export type RegionDto = z.infer<typeof RegionSchema>;

export const RegionListSchema = z.object({ regions: z.array(RegionSchema) });
export type RegionListDto = z.infer<typeof RegionListSchema>;

export const SaveRegionSchema = z.object({
  name: z.string().trim().min(1, 'The name is required').max(80),
  /** An organisation is in one region at most, so these leave the region they were in. */
  organisationCodes: z
    .array(OrganisationCodeSchema)
    .max(MAX_NATIONAL_ORGANISATIONS)
    .transform(unique),
  coordinatorIds: usernameList(50).transform(unique),
  /** Of the region that is changed; null for a new one. */
  updatedAt: z.string().nullable(),
});
export type SaveRegionInput = z.infer<typeof SaveRegionSchema>;
