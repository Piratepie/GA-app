import { z } from 'zod';
import { MajorityTypeSchema } from './voting.js';

const daysBefore = z.number().int().min(0).max(365);

/**
 * The numbers of the assembly that administrators can change. The defaults come from the ESN
 * Statutes of July 2026. A new rule needs a default here, and then also works for apps that
 * already saved their rules.
 */
export const GaRulesSchema = z.object({
  /** Statutes 70.1a: the International Board changes the Statutes or Internal Rules (71.1). */
  boardSubmitDays: daysBefore.default(61),
  boardPublishDays: daysBefore.default(60),
  /** Statutes 70.1b: National Organisations; 72.1: all other proposals. */
  submitDays: daysBefore.default(31),
  publishDays: daysBefore.default(30),
  /** Statutes 70.2: changes to a proposal that somebody else submitted. */
  amendmentSubmitDays: daysBefore.default(16),
  amendmentPublishDays: daysBefore.default(15),
  /** Statutes 38.3: the day that counts for the voting weights, also with online voting before. */
  weightReferenceDays: daysBefore.default(30),
  weightReferenceOnlineDays: daysBefore.default(15),
  weightPublishDays: daysBefore.default(7),
  /** Statutes 70.5. */
  statutesMajority: MajorityTypeSchema.default('TWO_THIRDS'),
  /** Statutes 71.2. */
  internalRulesMajority: MajorityTypeSchema.default('SIMPLE'),
  /** Statutes 33.5. */
  otherMajority: MajorityTypeSchema.default('RELATIVE'),
  /** Statutes 70.4 and 71.3. */
  amendmentMajority: MajorityTypeSchema.default('SIMPLE'),
  /** Statutes 40.1: days after the last day in which the minutes are sent to all members. */
  minutesDays: daysBefore.default(30),
  /** Statutes 33.5: procedural proposals. */
  proceduralMajority: MajorityTypeSchema.default('RELATIVE'),
  /** Statutes 34.5: to exclude somebody from the assembly. */
  exclusionMajority: MajorityTypeSchema.default('TWO_THIRDS'),
  /** Statutes 34.1 and 38.4: before the meeting begins. */
  delegationSubmitDays: daysBefore.default(1),
  /** Statutes 34.1, Internal Rules 2.1. */
  maxDelegates: z.number().int().min(1).max(50).default(3),
  /** Statutes 38.4: for one holder. There is no maximum when a notary certifies the decisions. */
  maxProxies: z.number().int().min(0).max(100).default(2),
  /** Statutes 34.1: in writing, signed by the legal representative. */
  delegationDocumentRequired: z.boolean().default(true),
  /** Speaking time that a new agenda starts with; null is no limit. */
  speakingSeconds: z.number().int().min(10).max(3_600).nullable().default(null),
});
export type GaRules = z.infer<typeof GaRulesSchema>;

export const DEFAULT_GA_RULES: GaRules = GaRulesSchema.parse({});

/** Reads what is stored. Something unreadable gives the defaults instead of an error. */
export function parseGaRules(stored: unknown): GaRules {
  return GaRulesSchema.safeParse(stored).data ?? DEFAULT_GA_RULES;
}
