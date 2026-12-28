import { z } from 'zod';
import { MAX_NATIONAL_ORGANISATIONS, MAX_SECTIONS_PER_ORGANISATION } from '../constants/index.js';

/** The two values that the voting weight of an organisation depends on (Statutes 38.2). */
const values = {
  sectionCount: z.number().int().min(0).max(MAX_SECTIONS_PER_ORGANISATION),
  hasVotingRight: z.boolean(),
};

export const NationalOrganisationSchema = z.object({
  id: z.string(),
  /** What the section codes of its Sections start with, such as BE in BE-BRUX-ULB. */
  code: z.string(),
  /** The country, written as in ESN Accounts. */
  name: z.string(),
  ...values,
  updatedAt: z.string(),
});
export type NationalOrganisationDto = z.infer<typeof NationalOrganisationSchema>;

export const NationalOrganisationListSchema = z.object({
  organisations: z.array(NationalOrganisationSchema),
});
export type NationalOrganisationListDto = z.infer<typeof NationalOrganisationListSchema>;

export const OrganisationCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,4}$/, 'The code must be 2 to 4 letters');

export const SaveNationalOrganisationSchema = z.object({
  code: OrganisationCodeSchema,
  name: z.string().trim().min(1, 'The name is required').max(100),
  ...values,
});
export type SaveNationalOrganisationInput = z.infer<typeof SaveNationalOrganisationSchema>;

/** Only the organisations that changed, so that two people can work on the list at once. */
export const UpdateOrganisationValuesSchema = z.object({
  organisations: z
    .array(z.object({ id: z.string().min(1), ...values }))
    .min(1)
    .max(MAX_NATIONAL_ORGANISATIONS),
});
export type UpdateOrganisationValuesInput = z.infer<typeof UpdateOrganisationValuesSchema>;
