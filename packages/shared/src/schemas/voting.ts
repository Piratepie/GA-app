import { z } from 'zod';
import {
  MAX_BALLOT_OPTIONS,
  MAX_TICKET_WEIGHT,
  MAX_VOTERS_PER_SESSION,
  MIN_BALLOT_OPTIONS,
  MIN_TICKET_WEIGHT,
  ROLL_CALL_NUMBER_LENGTH,
} from '../constants/index.js';
import { SESSION_PERMISSIONS } from '../permissions/catalog.js';
import { PublicationMomentSchema } from './publication.js';

export const MajorityTypeSchema = z.enum(['RELATIVE', 'SIMPLE', 'TWO_THIRDS']);
export type MajorityType = z.infer<typeof MajorityTypeSchema>;

export const VotingSessionTypeSchema = z.enum([
  'FORM_PUBLIC',
  'FORM_SECRET',
  'IMMEDIATE',
  'ROLL_CALL',
]);
export type VotingSessionType = z.infer<typeof VotingSessionTypeSchema>;

/** Computed by the server from its own clock, so clients never compare timestamps themselves. */
export const VotingSessionStatusSchema = z.enum([
  'DRAFT',
  'SCHEDULED',
  'READY',
  'OPEN',
  'ENDED',
  'PUBLISHED',
]);
export type VotingSessionStatus = z.infer<typeof VotingSessionStatusSchema>;

export const VotingTicketStatusSchema = z.enum(['NOT_SIGNED_IN', 'SIGNED_IN', 'VOTED']);
export type VotingTicketStatus = z.infer<typeof VotingTicketStatusSchema>;

/**
 * How many must be present. ESN Statutes: more than half of the votes (33.6 with 38.5), more than
 * half of the members to amend the Statutes or Internal Rules (70.3, 71.1), four fifths of the
 * members to dissolve (73.2), and none at a second meeting for the same purpose.
 */
export const QuorumRuleSchema = z.enum([
  'HALF_OF_VOTES',
  'HALF_OF_SEATS',
  'FOUR_FIFTHS_OF_SEATS',
  'NONE',
]);
export type QuorumRule = z.infer<typeof QuorumRuleSchema>;

export const QuorumSchema = z.object({
  rule: QuorumRuleSchema,
  isMet: z.boolean(),
  presentSeats: z.number().int(),
  totalSeats: z.number().int(),
  presentWeight: z.number().int(),
  totalWeight: z.number().int(),
  /** Seats of the vote that the roll call does not have. They count as absent. */
  seatsNotOnRollCall: z.number().int(),
  rollCallName: z.string(),
});
export type QuorumDto = z.infer<typeof QuorumSchema>;

/** Null when nobody was checked in at a roll call of the same event. */
export const QuorumResponseSchema = z.object({ quorum: QuorumSchema.nullable() });

export const MajorityRulesSchema = z.object({
  excludeAbstentions: z.boolean(),
  simpleStrict: z.boolean(),
  twoThirdsInclusive: z.boolean(),
});

export const VotingOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  sortOrder: z.number().int(),
});
export type VotingOptionDto = z.infer<typeof VotingOptionSchema>;

export const VotingBallotSchema = z.object({
  id: z.string(),
  text: z.string(),
  majorityType: MajorityTypeSchema,
  sortOrder: z.number().int(),
  isApproval: z.boolean(),
  options: z.array(VotingOptionSchema),
});
export type VotingBallotDto = z.infer<typeof VotingBallotSchema>;

export const VotingTicketSchema = z.object({
  id: z.string(),
  voterIdentifier: z.string(),
  label: z.string(),
  weight: z.number().int(),
  /** True when the current user holds this seat and can vote with it. */
  isOwn: z.boolean(),
  holderUserId: z.string().nullable(),
  holderName: z.string().nullable(),
  holderEmail: z.string().nullable(),
  isGuest: z.boolean(),
  hasGuestCode: z.boolean(),
  status: VotingTicketStatusSchema,
  signedInAt: z.string().nullable(),
  votedAt: z.string().nullable(),
  presentAt: z.string().nullable(),
});
export type VotingTicketDto = z.infer<typeof VotingTicketSchema>;

export const VotingSessionSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  type: VotingSessionTypeSchema,
  isWeighted: z.boolean(),
  eventId: z.string().nullable(),
  publishedSince: z.string().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  /** Opens and closes by itself; null once voting has started. */
  plannedOpening: z
    .object({ startsAt: z.string(), endsAt: z.string(), sendOpenEmail: z.boolean() })
    .nullable(),
  timezone: z.string().nullable(),
  resultsPublished: z.boolean(),
  publishedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  status: VotingSessionStatusSchema,
  /** True when the current user has any of the permissions below in this session. */
  canManage: z.boolean(),
  myPermissions: z.array(z.enum(SESSION_PERMISSIONS)),
  scrutineers: z.array(z.string()),
  /** People with one role in this session only. Empty for those who cannot manage it. */
  helpers: z.array(z.object({ userId: z.string(), roleId: z.string(), roleName: z.string() })),
  majorityRulesOverride: MajorityRulesSchema.nullable(),
  quorumRule: QuorumRuleSchema,
});
export type VotingSessionSummaryDto = z.infer<typeof VotingSessionSummarySchema>;

export const VotingSessionSchema = VotingSessionSummarySchema.extend({
  ballots: z.array(VotingBallotSchema),
  /** Every seat for managers; only the seats they hold for everyone else. */
  tickets: z.array(VotingTicketSchema),
  /**
   * For somebody without a seat, until voting closes: who holds the seat of their own National
   * Organisation. `name` is null when nobody does. It never says whether that person has voted.
   */
  countryVoter: z.object({ seat: z.string(), name: z.string().nullable() }).nullable(),
});
export type VotingSessionDto = z.infer<typeof VotingSessionSchema>;

export const EarlyEndResponseSchema = VotingSessionSchema.extend({ ended: z.boolean() });
export type EarlyEndDto = z.infer<typeof EarlyEndResponseSchema>;

export const VotingSessionsListResponseSchema = z.object({
  sessions: z.array(VotingSessionSummarySchema),
});

const isoDate = z.iso.datetime({ offset: true });
const userId = z
  .string()
  .trim()
  .min(1)
  .max(140)
  .transform((value) => value.toLowerCase());

const sessionFields = {
  name: z.string().trim().min(1, 'Session name is required').max(200),
  description: z.string().trim().max(10_000),
  eventId: z.string().min(1).nullable(),
  publishedSince: PublicationMomentSchema.nullable(),
  scrutineers: z.array(userId).max(100),
  helpers: z.array(z.object({ userId, roleId: z.string().min(1) })).max(200),
  majorityRulesOverride: MajorityRulesSchema.nullable(),
  quorumRule: QuorumRuleSchema,
};

export const CreateVotingSessionSchema = z.object({
  name: sessionFields.name,
  description: sessionFields.description.default(''),
  type: VotingSessionTypeSchema,
  isWeighted: z.boolean().default(false),
  eventId: sessionFields.eventId.default(null),
  publishedSince: sessionFields.publishedSince.default(null),
  scrutineers: sessionFields.scrutineers.default([]),
  helpers: sessionFields.helpers.default([]),
  majorityRulesOverride: sessionFields.majorityRulesOverride.default(null),
  quorumRule: sessionFields.quorumRule.default('HALF_OF_VOTES'),
});
export type CreateVotingSessionInput = z.infer<typeof CreateVotingSessionSchema>;
export type CreateVotingSessionPayload = z.input<typeof CreateVotingSessionSchema>;

/** `type` and `isWeighted` are immutable after creation and therefore not part of this schema. */
export const UpdateVotingSessionSchema = z.object(sessionFields).partial();
export type UpdateVotingSessionInput = z.infer<typeof UpdateVotingSessionSchema>;

export const BallotInputSchema = z
  .object({
    text: z.string().trim().min(1, 'Ballot question is required').max(2_000),
    majorityType: MajorityTypeSchema,
    /** Yes or no to one proposal: the first option adopts it and the second one rejects it. */
    isApproval: z.boolean().default(false),
    options: z
      .array(z.string().trim().min(1, 'Option label is required').max(300))
      .min(MIN_BALLOT_OPTIONS, 'A ballot needs at least two options')
      .max(MAX_BALLOT_OPTIONS),
  })
  .refine(({ isApproval, options }) => !isApproval || options.length === 2, {
    path: ['options'],
    message: 'A yes or no question has exactly two options',
  });
export type BallotInput = z.infer<typeof BallotInputSchema>;

export const ReplaceBallotsSchema = z.object({
  ballots: z.array(BallotInputSchema).max(200),
});
export type ReplaceBallotsInput = z.infer<typeof ReplaceBallotsSchema>;

export const VoterInputSchema = z.object({
  voterIdentifier: z.string().trim().min(1, 'Voter identifier is required').max(140),
  label: z.string().trim().min(1, 'Voter label is required').max(200),
  weight: z.number().int().min(MIN_TICKET_WEIGHT).max(MAX_TICKET_WEIGHT).default(1),
  holderUserId: userId.nullish().transform((value) => value ?? null),
  holderEmail: z
    .email()
    .nullish()
    .transform((value) => value?.trim().toLowerCase() ?? null),
  isGuest: z.boolean().default(false),
});
export type VoterInput = z.infer<typeof VoterInputSchema>;

export const AddVotersSchema = z.object({
  voters: z.array(VoterInputSchema).min(1).max(MAX_VOTERS_PER_SESSION),
});
export type AddVotersPayload = z.input<typeof AddVotersSchema>;

export const VoterRollResponseSchema = z.object({
  tickets: z.array(VotingTicketSchema),
  count: z.number().int(),
  totalWeight: z.number().int(),
  /** Seats nobody can vote with yet: no holder, or a holder who never signed in. */
  missingHolderCount: z.number().int(),
  warnings: z.array(z.string()),
});
export type VoterRollDto = z.infer<typeof VoterRollResponseSchema>;

export const ImportVotersFromSessionSchema = z.object({ sourceSessionId: z.string().min(1) });

const MAX_VOTING_MINUTES = 366 * 24 * 60;

export const StartVotingSessionSchema = z
  .object({
    /** Counted by the clock of the server. */
    minutes: z.number().int().positive().max(MAX_VOTING_MINUTES).optional(),
    /** Instead of `minutes`: a time that somebody typed. */
    endsAt: isoDate.optional(),
    timezone: z.string().trim().min(1).max(100).optional(),
    sendOpenEmail: z.boolean().default(false),
  })
  .refine(({ minutes, endsAt }) => (minutes === undefined) !== (endsAt === undefined), {
    path: ['endsAt'],
    message: 'Send either minutes or endsAt',
  });
export type StartVotingSessionInput = z.infer<typeof StartVotingSessionSchema>;

export const PlanVotingSchema = z.object({
  startsAt: isoDate,
  endsAt: isoDate,
  sendOpenEmail: z.boolean().default(false),
});
export type PlanVotingInput = z.infer<typeof PlanVotingSchema>;

export const ExtendVotingSessionSchema = z.object({ endsAt: isoDate });

export const BallotChoiceSchema = z.object({
  ballotId: z.string().min(1),
  /** `null` is an explicit abstention. */
  optionId: z.string().min(1).nullable(),
});
export type BallotChoice = z.infer<typeof BallotChoiceSchema>;

const voteFields = {
  idempotencyKey: z.string().trim().min(1).max(200),
  choices: z.array(BallotChoiceSchema).min(1).max(200),
};

export const SubmitVoteSchema = z.object({ ticketId: z.string().min(1), ...voteFields });
export type SubmitVoteInput = z.infer<typeof SubmitVoteSchema>;

export const SubmitGuestVoteSchema = z.object({
  code: z.string().min(1).max(200).optional(),
  ...voteFields,
});

export const VoteReceiptSchema = z.object({ recorded: z.literal(true), votedAt: z.string() });
export type VoteReceiptDto = z.infer<typeof VoteReceiptSchema>;

export const PendingVotesResponseSchema = z.object({
  sessions: z.array(
    z.object({
      sessionId: z.string(),
      name: z.string(),
      endsAt: z.string(),
      tickets: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          weight: z.number().int(),
          votedAt: z.string().nullable(),
        }),
      ),
    }),
  ),
});
export type PendingVotesDto = z.infer<typeof PendingVotesResponseSchema>;

export const ReassignTicketSchema = z.object({
  newHolderUserId: userId,
  reason: z.string().trim().max(500).default(''),
});

export const TicketHistoryResponseSchema = z.object({
  changes: z.array(
    z.object({
      previousHolderUserId: z.string().nullable(),
      newHolderUserId: z.string().nullable(),
      changedByUserId: z.string(),
      reason: z.string().nullable(),
      changedAt: z.string(),
    }),
  ),
});
export type TicketHistoryDto = z.infer<typeof TicketHistoryResponseSchema>;

export const CreateGuestCodeSchema = z.object({
  sendEmail: z.boolean().default(false),
  email: z.email().optional(),
});

export const GuestCodeResponseSchema = z.object({
  code: z.string(),
  voteUrl: z.string(),
  emailSent: z.boolean(),
});
export type GuestCodeDto = z.infer<typeof GuestCodeResponseSchema>;

export const GuestVotingSessionSchema = z.object({
  sessionId: z.string(),
  name: z.string(),
  description: z.string(),
  type: VotingSessionTypeSchema,
  status: VotingSessionStatusSchema,
  endsAt: z.string().nullable(),
  timezone: z.string().nullable(),
  ticketId: z.string(),
  seatLabel: z.string(),
  weight: z.number().int(),
  isWeighted: z.boolean(),
  votedAt: z.string().nullable(),
  ballots: z.array(VotingBallotSchema),
});
export type GuestVotingSessionDto = z.infer<typeof GuestVotingSessionSchema>;

export const BallotResultOptionSchema = z.object({
  optionId: z.string(),
  label: z.string(),
  weight: z.number(),
  rawPercent: z.number(),
  validPercent: z.number(),
  /** Only present for FORM_PUBLIC sessions. */
  voters: z.array(z.string()).optional(),
});

export const BallotResultSchema = z.object({
  ballotId: z.string(),
  text: z.string(),
  majorityType: MajorityTypeSchema,
  isApproval: z.boolean(),
  castWeight: z.number(),
  validWeight: z.number(),
  abstainWeight: z.number(),
  absentWeight: z.number(),
  winnerOptionId: z.string().nullable(),
  metThreshold: z.boolean(),
  isTie: z.boolean(),
  options: z.array(BallotResultOptionSchema),
  /** Only present when votes are public: FORM_PUBLIC, or a show of hands recorded per seat. */
  abstainVoters: z.array(z.string()).optional(),
  /** Only present for a show of hands recorded per seat: seat id to option id, null = abstain. */
  seatChoices: z.record(z.string(), z.string().nullable()).optional(),
});
export type BallotResultDto = z.infer<typeof BallotResultSchema>;

export const VotingResultsSchema = z.object({
  sessionId: z.string(),
  type: VotingSessionTypeSchema,
  isWeighted: z.boolean(),
  resultsPublished: z.boolean(),
  totalSessionWeight: z.number(),
  castWeight: z.number(),
  absentWeight: z.number(),
  rules: MajorityRulesSchema,
  /** When voting started, or a show of hands was published. Null when it was not known. */
  quorum: QuorumSchema.nullable(),
  ballots: z.array(BallotResultSchema),
  /** Only present for ROLL_CALL sessions. */
  attendance: z.object({ present: z.array(z.string()), absent: z.array(z.string()) }).optional(),
});
export type VotingResultsDto = z.infer<typeof VotingResultsSchema>;

const weightCount = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

export const ImmediateResultsSchema = z.object({
  publish: z.boolean().default(false),
  participantSeatIds: z.array(z.string()).max(MAX_VOTERS_PER_SESSION).default([]),
  ballotCounts: z
    .array(
      z.object({
        ballotId: z.string().min(1),
        optionWeights: z.record(z.string(), weightCount).default({}),
        abstainWeight: weightCount.default(0),
        /**
         * Seat id to option id (null = abstain), for writing down who raised a hand for what.
         * The server then adds up the seats itself and ignores the counts above.
         */
        seatChoices: z.record(z.string(), z.string().nullable()).optional(),
      }),
    )
    .max(200),
});
export type ImmediateResultsPayload = z.input<typeof ImmediateResultsSchema>;
export type ImmediateResultsInput = z.infer<typeof ImmediateResultsSchema>;

export const RollCallQrTokenSchema = z.object({
  token: z.string(),
  checkInUrl: z.string(),
  /** Shown next to the QR code. Whoever scans the code has to type the number that comes after it. */
  number: z.string(),
  expiresAt: z.string(),
  /** The time on the server, because the clock of the laptop with the big screen can be wrong. */
  now: z.string(),
});
export type RollCallQrTokenDto = z.infer<typeof RollCallQrTokenSchema>;

export const RollCallCheckInSchema = z.object({
  token: z.string().min(1).max(200),
  number: z.string().length(ROLL_CALL_NUMBER_LENGTH),
});
export type RollCallCheckInInput = z.infer<typeof RollCallCheckInSchema>;
export const RollCallCheckInResponseSchema = z.object({
  presentAt: z.string(),
  seats: z.array(z.string()),
});
export type RollCallCheckInDto = z.infer<typeof RollCallCheckInResponseSchema>;

export const SetPresenceSchema = z.object({ present: z.boolean() });

export const RollCallResultsSchema = z.object({
  /** The complete list of present seats; leave out to keep the live attendance as it is. */
  presentSeatIds: z.array(z.string()).max(MAX_VOTERS_PER_SESSION).optional(),
  publish: z.boolean().default(false),
});

export const HolderCandidatesResponseSchema = z.object({
  users: z.array(
    z.object({ id: z.string(), name: z.string(), section: z.string(), country: z.string() }),
  ),
});
export type HolderCandidateDto = z.infer<typeof HolderCandidatesResponseSchema>['users'][number];
