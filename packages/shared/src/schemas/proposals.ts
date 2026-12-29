import { z } from 'zod';
import { MajoritySchema } from './majorities.js';
import { UserSummarySchema } from './users.js';
import { QuorumRuleSchema } from './voting.js';

export const ProposalKindSchema = z.enum(['STATUTES', 'INTERNAL_RULES', 'OTHER']);
export type ProposalKind = z.infer<typeof ProposalKindSchema>;

/** The International Board has an earlier deadline than the National Organisations. */
export const ProposerTypeSchema = z.enum(['BOARD', 'ORGANISATION']);
export type ProposerType = z.infer<typeof ProposerTypeSchema>;
export const ProposerType = ProposerTypeSchema.enum;

/** SUBMITTED waits for a check, RETURNED has to be changed first, PUBLISHED is for everybody. */
export const ProposalStatusSchema = z.enum(['SUBMITTED', 'RETURNED', 'PUBLISHED', 'WITHDRAWN']);
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;
export const ProposalStatus = ProposalStatusSchema.enum;

export const ProposalOutcomeSchema = z.enum(['ADOPTED', 'REJECTED']);
export type ProposalOutcome = z.infer<typeof ProposalOutcomeSchema>;
export const ProposalOutcome = ProposalOutcomeSchema.enum;

export const ProposalDeadlineTypeSchema = z.enum(['BOARD', 'GENERAL', 'AMENDMENT']);
export type ProposalDeadlineType = z.infer<typeof ProposalDeadlineTypeSchema>;
export const ProposalDeadlineType = ProposalDeadlineTypeSchema.enum;

export const ProposalDeadlineSchema = z.object({
  type: ProposalDeadlineTypeSchema,
  /** Last day to submit, in the time zone of the app. */
  submitBy: z.string(),
  /** Last day for the team to publish what came in. */
  publishBy: z.string(),
  isOpen: z.boolean(),
});
export type ProposalDeadline = z.infer<typeof ProposalDeadlineSchema>;

export const ProposalSummarySchema = z.object({
  id: z.string(),
  /** Such as P3, or P3-A1 for its first amendment; null until it is published. */
  reference: z.string().nullable(),
  /** The proposal that this one amends. */
  parentId: z.string().nullable(),
  kind: ProposalKindSchema,
  title: z.string(),
  proposer: ProposerTypeSchema,
  /** The National Organisation, or the board. */
  proposerName: z.string(),
  status: ProposalStatusSchema,
  outcome: ProposalOutcomeSchema.nullable(),
  isOwn: z.boolean(),
  submittedAt: z.string(),
});
export type ProposalSummaryDto = z.infer<typeof ProposalSummarySchema>;

export const ProposalSchema = ProposalSummarySchema.extend({
  event: z.object({ id: z.string(), name: z.string() }),
  submittedBy: UserSummarySchema,
  rationale: z.string(),
  currentText: z.string(),
  proposedText: z.string(),
  /** What has to change, or a remark at publication. Only for the submitter and the team. */
  reviewNote: z.string().nullable(),
  publishedAt: z.string().nullable(),
  updatedAt: z.string(),
  canManage: z.boolean(),
  canEdit: z.boolean(),
  /** Whether the current user can propose a change to this one now. */
  canAmend: z.boolean(),
  /** `name` is null when the current user may not see the vote yet. */
  votingSession: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  majority: MajoritySchema,
  quorumRule: QuorumRuleSchema,
  parent: ProposalSummarySchema.nullable(),
  /** The order in which they were published; the assembly votes on them before the proposal. */
  amendments: z.array(ProposalSummarySchema),
});
export type ProposalDto = z.infer<typeof ProposalSchema>;

export const ProposalListSchema = z.object({
  /** Null when there are no events at all. */
  event: z.object({ id: z.string(), name: z.string(), startsOn: z.string().nullable() }).nullable(),
  canManage: z.boolean(),
  canSubmit: z.boolean(),
  /** Whether the current user can submit for the International Board. */
  isBoard: z.boolean(),
  /** Filled in when somebody submits for their own organisation. */
  organisation: z.string(),
  /** Empty while the first day of the event is not set. */
  deadlines: z.array(ProposalDeadlineSchema),
  proposals: z.array(ProposalSummarySchema),
});
export type ProposalListDto = z.infer<typeof ProposalListSchema>;

const text = z.string().trim().max(50_000);
const proposalText = {
  title: z.string().trim().min(1).max(200),
  rationale: text.min(1),
  /** Empty for something new. An amendment always starts from the text of the proposal. */
  currentText: text.default(''),
  /** Empty to delete something. */
  proposedText: text.default(''),
};

export const SubmitProposalSchema = z.object({
  ...proposalText,
  eventId: z.string().min(1),
  /** Taken over from the proposal for an amendment. */
  kind: ProposalKindSchema.default('OTHER'),
  parentId: z.string().min(1).nullable().default(null),
  proposer: ProposerTypeSchema.default('ORGANISATION'),
  /** Only for the team, to enter a proposal that somebody sent in another way. */
  proposerName: z.string().trim().min(1).max(140).optional(),
});
export type SubmitProposalInput = z.infer<typeof SubmitProposalSchema>;
export type SubmitProposalPayload = z.input<typeof SubmitProposalSchema>;

export const UpdateProposalSchema = z.object(proposalText);
export type UpdateProposalInput = z.infer<typeof UpdateProposalSchema>;
export type UpdateProposalPayload = z.input<typeof UpdateProposalSchema>;

export const ProposalReviewSchema = z.enum(['PUBLISH', 'RETURN']);
export type ProposalReview = z.infer<typeof ProposalReviewSchema>;
export const ProposalReview = ProposalReviewSchema.enum;

export const ReviewProposalSchema = z
  .object({
    decision: ProposalReviewSchema,
    note: z.string().trim().max(5_000).default(''),
    /** The version that was read, so that nobody publishes a text they have not seen. */
    updatedAt: z.string(),
  })
  .refine((input) => input.decision === 'PUBLISH' || input.note !== '', {
    path: ['note'],
    message: 'Say what has to change',
  });
export type ReviewProposalInput = z.infer<typeof ReviewProposalSchema>;

/** What the assembly did with it. A field that is left out stays as it is. */
export const DecideProposalSchema = z
  .object({
    outcome: ProposalOutcomeSchema.nullable(),
    votingSessionId: z.string().min(1).nullable(),
  })
  .partial();
export type DecideProposalInput = z.infer<typeof DecideProposalSchema>;
