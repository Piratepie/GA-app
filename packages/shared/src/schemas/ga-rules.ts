import { z } from 'zod';
import { FractionSchema } from './fraction.js';

/** The id of a majority of the organisation. The server checks that it exists. */
const majorityId = z.string().min(1).max(60);
const daysBefore = z.number().int().min(0).max(365);

/**
 * The numbers of the assembly that administrators can change. A new rule also needs a default
 * below, and then also works for apps that already saved their rules.
 */
export const GaRulesSchema = z.object({
  /** Statutes 70.1a: the International Board changes the Statutes or Internal Rules (71.1). */
  boardSubmitDays: daysBefore,
  boardPublishDays: daysBefore,
  /** Statutes 70.1b: National Organisations; 72.1: all other proposals. */
  submitDays: daysBefore,
  publishDays: daysBefore,
  /** Statutes 70.2: changes to a proposal that somebody else submitted. */
  amendmentSubmitDays: daysBefore,
  amendmentPublishDays: daysBefore,
  /** Statutes 38.3: the day that counts for the voting weights, also with online voting before. */
  weightReferenceDays: daysBefore,
  weightReferenceOnlineDays: daysBefore,
  weightPublishDays: daysBefore,
  /** Statutes 38.2: the part of all votes that every member gets as much of. */
  equalVoteShare: FractionSchema,
  /** Statutes 70.5. */
  statutesMajority: majorityId,
  /** Statutes 71.2. */
  internalRulesMajority: majorityId,
  /** Statutes 33.5. */
  otherMajority: majorityId,
  /** Statutes 70.4 and 71.3. */
  amendmentMajority: majorityId,
  /** Statutes 40.1: days after the last day in which the minutes are sent to all members. */
  minutesDays: daysBefore,
  /** Statutes 33.5: procedural proposals. */
  proceduralMajority: majorityId,
  /** Statutes 34.5: to exclude somebody from the assembly. */
  exclusionMajority: majorityId,
  /** Statutes 34.1 and 38.4: before the meeting begins. */
  delegationSubmitDays: daysBefore,
  /** Statutes 34.1, Internal Rules 2.1. */
  maxDelegates: z.number().int().min(1).max(50),
  /** Statutes 38.4: for one holder. There is no maximum when a notary certifies the decisions. */
  maxProxies: z.number().int().min(0).max(100),
  /** Statutes 34.1: in writing, signed by the legal representative. */
  delegationDocumentRequired: z.boolean(),
  /** Statutes 37.5. Null for an organisation that sends out only one agenda. */
  agendaProvisionalDays: daysBefore.nullable(),
  /** Statutes 37.5. */
  agendaFinalDays: daysBefore,
  /** Speaking time that a new agenda starts with; null is no limit. */
  speakingSeconds: z.number().int().min(10).max(3_600).nullable(),
});
export type GaRules = z.infer<typeof GaRulesSchema>;

/** The rules that point to a majority. */
export const MAJORITY_RULES = [
  'statutesMajority',
  'internalRulesMajority',
  'otherMajority',
  'amendmentMajority',
  'proceduralMajority',
  'exclusionMajority',
] as const satisfies readonly (keyof GaRules)[];

/** From the ESN Statutes of July 2026. */
export const DEFAULT_GA_RULES: GaRules = {
  boardSubmitDays: 61,
  boardPublishDays: 60,
  submitDays: 31,
  publishDays: 30,
  amendmentSubmitDays: 16,
  amendmentPublishDays: 15,
  weightReferenceDays: 30,
  weightReferenceOnlineDays: 15,
  weightPublishDays: 7,
  equalVoteShare: { numerator: 1, denominator: 2 },
  statutesMajority: 'TWO_THIRDS',
  internalRulesMajority: 'SIMPLE',
  otherMajority: 'RELATIVE',
  amendmentMajority: 'SIMPLE',
  minutesDays: 30,
  proceduralMajority: 'RELATIVE',
  exclusionMajority: 'TWO_THIRDS',
  delegationSubmitDays: 1,
  maxDelegates: 3,
  maxProxies: 2,
  delegationDocumentRequired: true,
  agendaProvisionalDays: 30,
  agendaFinalDays: 7,
  speakingSeconds: null,
};

/** Reads what is stored. Something unreadable gives the defaults instead of an error. */
export function parseGaRules(stored: unknown): GaRules {
  return (
    GaRulesSchema.safeParse({ ...DEFAULT_GA_RULES, ...Object(stored) }).data ?? DEFAULT_GA_RULES
  );
}
