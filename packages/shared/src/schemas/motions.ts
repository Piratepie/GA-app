import { z } from 'zod';
import { MajoritySchema } from './majorities.js';
import { UserSummarySchema } from './users.js';

/** The procedural proposals of Statutes 38.11, in the same order. */
export const MotionKindSchema = z.enum([
  'HOLD_VOTE',
  'CHANGE_AGENDA',
  'CLOSE_LIST',
  'SECRET_VOTE',
  'EXCLUDE',
]);
export type MotionKind = z.infer<typeof MotionKindSchema>;
export const MotionKind = MotionKindSchema.enum;

/**
 * WAITING until the chair takes it up. While it is OPEN people can object, and with an objection it
 * needs a vote (VOTING). DISMISSED: the chair did not admit it.
 */
export const MotionStatusSchema = z.enum([
  'WAITING',
  'OPEN',
  'VOTING',
  'ADOPTED',
  'REJECTED',
  'WITHDRAWN',
  'DISMISSED',
]);
export type MotionStatus = z.infer<typeof MotionStatusSchema>;
export const MotionStatus = MotionStatusSchema.enum;

/** These say nothing without an explanation: which change, or which person. */
export const MOTIONS_WITH_REQUIRED_TEXT: readonly MotionKind[] = ['CHANGE_AGENDA', 'EXCLUDE'];

export const MotionSchema = z.object({
  id: z.string(),
  kind: MotionKindSchema,
  status: MotionStatusSchema,
  text: z.string(),
  /** Null for somebody the chair entered by name. */
  user: UserSummarySchema.nullable(),
  /** Null when only the chair may know who proposes to exclude somebody. */
  name: z.string().nullable(),
  isOwn: z.boolean(),
  objectionCount: z.number().int(),
  hasObjected: z.boolean(),
  /** The names, for the chair only. */
  objectors: z.array(z.string()),
  /** Cannot be adopted without a vote. */
  needsVote: z.boolean(),
  majority: MajoritySchema,
  votingSession: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
});
export type MotionDto = z.infer<typeof MotionSchema>;

export const ProposeMotionSchema = z
  .object({
    kind: MotionKindSchema,
    text: z.string().trim().max(1_000).default(''),
    /** Only for the chair, to enter what somebody says in the room. */
    name: z.string().trim().min(1).max(140).optional(),
  })
  .refine((input) => input.text !== '' || !MOTIONS_WITH_REQUIRED_TEXT.includes(input.kind), {
    path: ['text'],
    message: 'Explain what you propose',
  });
export type ProposeMotionInput = z.infer<typeof ProposeMotionSchema>;
export type ProposeMotionPayload = z.input<typeof ProposeMotionSchema>;

export const UpdateMotionSchema = z.object({
  status: MotionStatusSchema.exclude(['WAITING', 'WITHDRAWN']),
  /** The vote in the app. Without one the chair counts hands or paper. */
  votingSessionId: z.string().min(1).optional(),
});
export type UpdateMotionInput = z.infer<typeof UpdateMotionSchema>;
