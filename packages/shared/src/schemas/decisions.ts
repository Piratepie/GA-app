import { z } from 'zod';
import { PaginationMetaSchema, PaginationQuerySchema } from './common.js';
import { ProposalOutcomeSchema } from './proposals.js';
import { BallotResultOptionSchema, BallotResultSchema } from './voting.js';

export const DecisionKindSchema = z.enum(['STATUTES', 'INTERNAL_RULES', 'ELECTION', 'OTHER']);
export type DecisionKind = z.infer<typeof DecisionKindSchema>;

/** PROPOSAL and VOTE come from the app itself, PAST was entered or imported by the team. */
export const DecisionSourceSchema = z.enum(['PROPOSAL', 'VOTE', 'PAST']);
export type DecisionSource = z.infer<typeof DecisionSourceSchema>;
export const DecisionSource = DecisionSourceSchema.enum;

export const DecisionSummarySchema = z.object({
  id: z.string(),
  source: DecisionSourceSchema,
  /** Such as P3, for a proposal. */
  reference: z.string().nullable(),
  title: z.string(),
  kind: DecisionKindSchema,
  /** Recorded by the team, or else what the vote decided. Null for an election. */
  outcome: ProposalOutcomeSchema.nullable(),
  /**
   * The option that won, or for a past decision the result in words. Null when `outcome` says the
   * same, as after a yes or no question.
   */
  result: z.string().nullable(),
  /** The vote was held, but no option got the majority it needed. */
  isWithoutWinner: z.boolean(),
  /** Too few were present, so whatever the votes were, nothing was decided. */
  isWithoutQuorum: z.boolean(),
  assembly: z.string().nullable(),
  /** YYYY-MM-DD, in the time zone of the app. */
  decidedOn: z.string().nullable(),
  /** False when the team left this vote out. Then only the team sees it. */
  isIncluded: z.boolean(),
});
export type DecisionSummaryDto = z.infer<typeof DecisionSummarySchema>;

/** Totals only: who voted what is never part of the register. */
export const DecisionBallotSchema = BallotResultSchema.omit({
  abstainVoters: true,
  seatChoices: true,
}).extend({ options: z.array(BallotResultOptionSchema.omit({ voters: true })) });
export type DecisionBallotDto = z.infer<typeof DecisionBallotSchema>;

const count = z.number().int().min(0).max(100_000_000).nullable();

export const DecisionSchema = DecisionSummarySchema.extend({
  text: z.string(),
  /** What the text replaced; empty for something new. */
  previousText: z.string(),
  proposalId: z.string().nullable(),
  /** Decided separately. An adopted one changes the text of the proposal. */
  amendments: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      outcome: ProposalOutcomeSchema.nullable(),
    }),
  ),
  votingSession: z.object({ id: z.string(), name: z.string() }).nullable(),
  ballot: DecisionBallotSchema.nullable(),
  /** What is known of a vote before this app. */
  pastVotes: z.object({ inFavour: count, against: count, abstentions: count }).nullable(),
  sourceUrl: z.string().nullable(),
  canManage: z.boolean(),
});
export type DecisionDto = z.infer<typeof DecisionSchema>;

export const DecisionListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(200).default(''),
  assembly: z.string().max(200).default(''),
  year: z
    .string()
    .regex(/^(\d{4})?$/)
    .default(''),
  kind: z.union([DecisionKindSchema, z.literal('')]).default(''),
  outcome: z.union([ProposalOutcomeSchema, z.literal('')]).default(''),
});
export type DecisionListQuery = z.infer<typeof DecisionListQuerySchema>;

export const DecisionListSchema = PaginationMetaSchema.extend({
  decisions: z.array(DecisionSummarySchema),
  /** Everything there is to filter by, the newest first. */
  assemblies: z.array(z.string()),
  years: z.array(z.string()),
  canManage: z.boolean(),
});
export type DecisionListDto = z.infer<typeof DecisionListSchema>;

export const SavePastDecisionSchema = z.object({
  decidedOn: z.iso.date(),
  assembly: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(300),
  kind: DecisionKindSchema.default('OTHER'),
  outcome: ProposalOutcomeSchema.nullable().default(null),
  result: z.string().trim().max(500).default(''),
  inFavour: count.default(null),
  against: count.default(null),
  abstentions: count.default(null),
  text: z.string().trim().max(50_000).default(''),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(2_000)
    .nullable()
    .default(null),
});
export type SavePastDecisionInput = z.infer<typeof SavePastDecisionSchema>;
export type SavePastDecisionPayload = z.input<typeof SavePastDecisionSchema>;

export const DECISION_IMPORT_COLUMNS = [
  'date',
  'assembly',
  'title',
  'kind',
  'outcome',
  'result',
  'inFavour',
  'against',
  'abstentions',
  'text',
  'sourceUrl',
] as const;

export const DecisionImportResultSchema = z.object({
  imported: z.number().int(),
  /** Rows that were in the register already. */
  skipped: z.number().int(),
});
export type DecisionImportResult = z.infer<typeof DecisionImportResultSchema>;

/** How a published vote appears in the register. */
export const RegisterVoteSchema = z.object({
  kind: DecisionKindSchema,
  isIncluded: z.boolean(),
});
export type RegisterVoteInput = z.infer<typeof RegisterVoteSchema>;
