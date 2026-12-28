import { z } from 'zod';
import { MAX_NATIONAL_ORGANISATIONS } from '../constants/index.js';
import { GaEventSchema } from './events.js';
import { FractionSchema } from './fraction.js';

const basis = {
  code: z.string(),
  sectionCount: z.number().int().min(0),
  hasVotingRight: z.boolean(),
};

export const VotingWeightRowSchema = z.object({
  ...basis,
  name: z.string(),
  /** Its part of the total. Always exact, and 0 without the right to vote. */
  weight: z.number().int().min(0),
});
export type VotingWeightRow = z.infer<typeof VotingWeightRowSchema>;

/** The document of Statutes 38.3. It stays as published when the list of organisations changes. */
export const PublishedWeightsSchema = z.object({
  referenceDate: z.iso.date(),
  publishedAt: z.string(),
  /** The rule of that moment: which part of the votes was shared equally. */
  equalShare: FractionSchema,
  rows: z.array(VotingWeightRowSchema),
  totalWeight: z.number().int(),
});
export type PublishedWeightsDto = z.infer<typeof PublishedWeightsSchema>;

export const VotingWeightsSchema = z.object({
  event: GaEventSchema.pick({ id: true, name: true, startsOn: true }),
  /** Null as long as the event does not have a first day. */
  dates: z
    .object({
      reference: z.iso.date(),
      /** With online voting before the assembly. */
      referenceOnline: z.iso.date(),
      publishBy: z.iso.date(),
      /** Today in the time zone of the app. */
      today: z.iso.date(),
    })
    .nullable(),
  published: PublishedWeightsSchema.nullable(),
});
export type VotingWeightsDto = z.infer<typeof VotingWeightsSchema>;

export const PublishWeightsSchema = z.object({
  hasOnlineVoting: z.boolean(),
  /** What the publisher saw. Refused when somebody changed the rule or the list in the meantime. */
  equalShare: FractionSchema,
  basis: z.array(z.object(basis)).max(MAX_NATIONAL_ORGANISATIONS),
});
export type PublishWeightsInput = z.infer<typeof PublishWeightsSchema>;
