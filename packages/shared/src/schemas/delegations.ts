import { z } from 'zod';
import { UserSummarySchema } from './users.js';

/** What the GA CT did with it. A change by the organisation has to be checked again. */
export const DelegationStatusSchema = z.enum(['SUBMITTED', 'RETURNED', 'CONFIRMED']);
export type DelegationStatus = z.infer<typeof DelegationStatusSchema>;
export const DelegationStatus = DelegationStatusSchema.enum;

/** Why nobody can cast the vote of an organisation, although it registered. */
export const DelegationProblemSchema = z.enum([
  /** The account of the person was deleted. */
  'NO_VOTER',
  /** The organisation that holds the proxy has not registered its own Voting Delegate. */
  'HOLDER_NOT_REGISTERED',
  /** The organisation that holds the proxy is represented by somebody else itself. */
  'HOLDER_GAVE_PROXY',
  /** Whoever holds the proxy has not answered yet, or said no. */
  'PROXY_NOT_ANSWERED',
  'PROXY_DECLINED',
]);
export type DelegationProblem = z.infer<typeof DelegationProblemSchema>;
export const DelegationProblem = DelegationProblemSchema.enum;

export const ProxyAnswerSchema = z.enum(['ACCEPTED', 'DECLINED']);
export type ProxyAnswer = z.infer<typeof ProxyAnswerSchema>;
export const ProxyAnswer = ProxyAnswerSchema.enum;

const OrganisationRefSchema = z.object({ id: z.string(), code: z.string(), name: z.string() });
export type OrganisationRef = z.infer<typeof OrganisationRefSchema>;

export const DelegationSchema = z.object({
  id: z.string(),
  organisation: OrganisationRefSchema,
  status: DelegationStatusSchema,
  delegates: z.array(UserSummarySchema),
  votingDelegate: UserSummarySchema.nullable(),
  proxyOrganisation: OrganisationRefSchema.nullable(),
  proxyPerson: UserSummarySchema.nullable(),
  /** Who casts the vote in the end, for example the Voting Delegate of the proxy holder. */
  voter: UserSummarySchema.nullable(),
  problem: DelegationProblemSchema.nullable(),
  /** The signed letter, for the team and the organisation. No address for who may not open it. */
  document: z.object({ id: z.string(), name: z.string(), url: z.string().nullable() }).nullable(),
  /** Sent in without a letter, so the legal representative still has to sign it in the app. */
  isToSign: z.boolean(),
  /** The text to sign, for who may sign it now. */
  statement: z.string().nullable(),
  /** Who signed it in the app, and when. */
  signedBy: UserSummarySchema.nullable(),
  signedAt: z.string().nullable(),
  /** Who accepted the proxy, and when. */
  proxyAcceptedBy: UserSummarySchema.nullable(),
  proxyAcceptedAt: z.string().nullable(),
  /** The user holds this proxy and still has to say yes or no. */
  canAnswerProxy: z.boolean(),
  reviewNote: z.string().nullable(),
  submittedBy: UserSummarySchema.nullable(),
  submittedAt: z.string(),
  updatedAt: z.string(),
  canEdit: z.boolean(),
});
export type DelegationDto = z.infer<typeof DelegationSchema>;

export const DelegationListSchema = z.object({
  event: z
    .object({ id: z.string(), name: z.string(), startsOn: z.iso.date().nullable() })
    .nullable(),
  /** Until the assembly begins. After that only the team can register somebody. */
  isOpen: z.boolean(),
  canManage: z.boolean(),
  /** The organisation the user can register for, or null. */
  ownOrganisation: OrganisationRefSchema.nullable(),
  /** All organisations with the right to vote. */
  organisations: z.array(OrganisationRefSchema),
  /** The regions the user coordinates, with their organisations that have the right to vote. */
  regions: z.array(
    z.object({ id: z.string(), name: z.string(), organisations: z.array(OrganisationRefSchema) }),
  ),
  /** Everything for the GA CT; for others only their region and what they have a part in. */
  delegations: z.array(DelegationSchema),
});
export type DelegationListDto = z.infer<typeof DelegationListSchema>;

const id = z.string().trim().min(1).max(140);

export const SaveDelegationSchema = z
  .object({
    delegateIds: z.array(id).max(100),
    /** Exactly one of these three says who casts the vote. */
    votingDelegateId: id.nullable().default(null),
    proxyOrganisationId: id.nullable().default(null),
    proxyUserId: id.nullable().default(null),
    documentId: id.nullable().default(null),
    /** Of the registration that is changed; null for a new one. */
    updatedAt: z.string().nullable().default(null),
  })
  .refine(
    (input) =>
      [input.votingDelegateId, input.proxyOrganisationId, input.proxyUserId].filter(Boolean)
        .length === 1,
    { message: 'Choose a Voting Delegate or one proxy holder', path: ['votingDelegateId'] },
  )
  .refine(
    (input) => !input.votingDelegateId || input.delegateIds.includes(input.votingDelegateId),
    { message: 'The Voting Delegate has to be one of the delegates', path: ['votingDelegateId'] },
  );
export type SaveDelegationInput = z.infer<typeof SaveDelegationSchema>;
export type SaveDelegationPayload = z.input<typeof SaveDelegationSchema>;

/** What the app fills in on the letter to sign. Without an organisation it stays empty. */
export const DelegationLetterQuerySchema = z.object({
  organisationId: id.optional(),
  /** Another organisation that votes for it, or else the person who votes. */
  proxyOrganisationId: id.optional(),
  voterId: id.optional(),
});
export type DelegationLetterQuery = z.infer<typeof DelegationLetterQuerySchema>;

export const SignDelegationSchema = z.object({
  /** The text as they saw it. The server refuses when it changed in the meantime. */
  statement: z.string().min(1).max(50_000),
  isLegalRepresentative: z.literal(true),
  /** On one line, so that nobody can add lines to the signed letter. */
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]*$/),
});
export type SignDelegationInput = z.infer<typeof SignDelegationSchema>;

export const AnswerProxySchema = z.object({ answer: ProxyAnswerSchema });
export type AnswerProxyInput = z.infer<typeof AnswerProxySchema>;

export const DelegationReviewSchema = z.enum(['CONFIRM', 'RETURN']);
export type DelegationReview = z.infer<typeof DelegationReviewSchema>;
export const DelegationReview = DelegationReviewSchema.enum;

export const ReviewDelegationSchema = z
  .object({
    decision: DelegationReviewSchema,
    note: z.string().trim().max(5_000).default(''),
    updatedAt: z.string(),
  })
  .refine((input) => input.decision === 'CONFIRM' || input.note !== '', {
    message: 'Say what has to change',
    path: ['note'],
  });
export type ReviewDelegationInput = z.infer<typeof ReviewDelegationSchema>;

/** What the registrations of the event would change on the voter list of a vote or roll call. */
export const RegisteredVotersSchema = z.object({
  changes: z.array(
    z.object({
      ticketId: z.string(),
      label: z.string(),
      currentHolder: z.string().nullable(),
      newHolder: z.string(),
      newHolderUserId: z.string(),
      /** The organisation or person that holds the proxy. Null for their own Voting Delegate. */
      proxyHolder: z.string().nullable(),
    }),
  ),
  /** Seats of organisations without a confirmed registration, or that nobody can vote for. */
  missing: z.array(z.string()),
  /** The seats that somebody uses with a confirmed proxy, by seat code. */
  proxies: z.array(z.object({ voterIdentifier: z.string(), proxyHolder: z.string() })),
});
export type RegisteredVotersDto = z.infer<typeof RegisteredVotersSchema>;
