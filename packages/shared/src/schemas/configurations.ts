import { z } from 'zod';
import { EMAIL_TEMPLATE_KEYS } from '../constants/index.js';
import { UserRoleSchema } from './auth.js';
import { GaRulesSchema } from './ga-rules.js';

export const UsersOriginDisplaySchema = z.enum(['country', 'section', 'both']);
export type UsersOriginDisplay = z.infer<typeof UsersOriginDisplaySchema>;

export const VotingRulesSchema = z.object({
  excludeAbstentions: z.boolean(),
  simpleStrict: z.boolean(),
  twoThirdsInclusive: z.boolean(),
});

function isValidIanaTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function hasControlOrWhitespace(value: string): boolean {
  if (/\s/.test(value)) return true;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function isValidHttpUrl(value: string): boolean {
  if (value === '') return true;
  if (hasControlOrWhitespace(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const LOCALE_CODE_REGEX = /^[a-z]{2}(-[a-z0-9]{2,4})?$/i;

export const RoleMappingSchema = z.record(
  UserRoleSchema,
  z.array(z.string().trim().min(1).max(120)).min(1).max(50),
);

export const PublicAuthProvidersSummarySchema = z.object({
  cas: z.boolean(),
  oauth: z.boolean(),
  dev: z.boolean(),
});

export const PublicConfigurationSchema = z.object({
  appTitle: z.string().min(1),
  appSubtitle: z.string(),
  supportEmail: z.string(),
  appLogoMediaId: z.string().nullable(),
  appLogoUrl: z.string().nullable(),
  appLogoDarkMediaId: z.string().nullable(),
  appLogoDarkUrl: z.string().nullable(),
  timezone: z.string().min(1),
  usersOriginDisplay: UsersOriginDisplaySchema,
  hideQATopics: z.boolean(),
  hideOpportunities: z.boolean(),
  hideVoting: z.boolean(),
  hideAgenda: z.boolean(),
  hideProposals: z.boolean(),
  hideBadges: z.boolean(),
  /** No notifications to phones and browsers while the app is closed. */
  hidePush: z.boolean(),
  enabledLanguages: z.array(z.string().min(1)),
  defaultLanguage: z.string().min(1),
  votingEntityLabel: z.string().min(1),
  privacyPolicyUrl: z.string(),
  legalEntityName: z.string(),
  authProviders: PublicAuthProvidersSummarySchema,
});

export type PublicConfiguration = z.infer<typeof PublicConfigurationSchema>;

export const AdminConfigurationSchema = PublicConfigurationSchema.extend({
  administrators: z.array(z.string()),
  /** Through their role in the GA Chairing Team. Cannot be changed here. */
  teamAdministrators: z.array(z.string()),
  dashboardManagers: z.array(z.string()),
  opportunitiesManagers: z.array(z.string()),
  bannedUsers: z.array(z.string()),
  allowedCountries: z.array(z.string()),
  allowedSections: z.array(z.string()),
  openLoginConfirmed: z.boolean(),
  gaCtAreAdministrators: z.boolean(),
  roleMapping: RoleMappingSchema,
  votingRules: VotingRulesSchema,
  gaRules: GaRulesSchema,
  personalDataRetentionMonths: z.number().int(),
  voterAddressMonths: z.number().int(),
  /** Nothing is deleted before this moment; null while there is nothing to delete. */
  personalDataDeletionFrom: z.string().nullable(),
  statisticsSmallestGroup: z.number().int(),
  /** Null keeps accounts that nobody uses. */
  unusedAccountMonths: z.number().int().nullable(),
  activityLogMonths: z.number().int(),
  updatedAt: z.string(),
});

export type AdminConfiguration = z.infer<typeof AdminConfigurationSchema>;

export const UpdateConfigurationSchema = z
  .object({
    appTitle: z.string().trim().min(1, 'Application title is required').max(120),
    appSubtitle: z.string().trim().max(240).default(''),
    supportEmail: z
      .string()
      .trim()
      .max(254)
      .refine((v) => v === '' || z.email().safeParse(v).success, 'Must be a valid email address')
      .default(''),
    appLogoMediaId: z.string().min(1).nullable().default(null),
    appLogoDarkMediaId: z.string().min(1).nullable().default(null),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine(isValidIanaTimezone, 'Must be a valid IANA timezone'),
    usersOriginDisplay: UsersOriginDisplaySchema,
    hideQATopics: z.boolean(),
    hideOpportunities: z.boolean(),
    hideVoting: z.boolean(),
    hideAgenda: z.boolean(),
    hideProposals: z.boolean(),
    hideBadges: z.boolean(),
    hidePush: z.boolean().default(false),
    enabledLanguages: z
      .array(z.string().regex(LOCALE_CODE_REGEX, 'Must be a valid locale code'))
      .min(1)
      .max(20),
    defaultLanguage: z.string().regex(LOCALE_CODE_REGEX, 'Must be a valid locale code'),
    votingEntityLabel: z.string().trim().min(1).max(60),
    privacyPolicyUrl: z
      .string()
      .trim()
      .max(2048)
      .refine(
        isValidHttpUrl,
        'Privacy policy URL must be a valid http:// or https:// URL without spaces or line breaks',
      )
      .default(''),
    legalEntityName: z.string().trim().max(160).default(''),
    administrators: z.array(z.string().trim().min(1).max(120)).max(200),
    dashboardManagers: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
    opportunitiesManagers: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
    bannedUsers: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
    allowedCountries: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
    allowedSections: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
    /** Everybody with an ESN account may sign in, on purpose. Left out: it stays as it is. */
    openLoginConfirmed: z.boolean().optional(),
    /** Members of the GA Chairing Team are administrators. Left out: it stays as it is. */
    gaCtAreAdministrators: z.boolean().optional(),
    roleMapping: RoleMappingSchema,
    votingRules: VotingRulesSchema,
    /** Left out: the rules stay as they are. */
    gaRules: GaRulesSchema.optional(),
    /** Months until old personal data is deleted. Left out: it stays as it is. */
    personalDataRetentionMonths: z.number().int().min(6).max(36).optional(),
    /**
     * Months until the addresses of voters are forgotten. Three at least, because the Statutes
     * (38.10) give people 60 days to contest a vote. Left out: it stays as it is.
     */
    voterAddressMonths: z.number().int().min(3).max(36).optional(),
    /** Countries and sections with fewer readers are not named. Left out: it stays as it is. */
    statisticsSmallestGroup: z.number().int().min(1).max(50).optional(),
    /** Months without a login until an account is removed; null keeps it. Left out: it stays as it is. */
    unusedAccountMonths: z.number().int().min(12).max(120).nullable().optional(),
    /**
     * Months after which names and details are taken out of the activity log. Two years at least,
     * so that nobody can use this to hide what they did. Left out: it stays as it is.
     */
    activityLogMonths: z.number().int().min(24).max(120).optional(),
  })
  .refine((d) => d.enabledLanguages.includes(d.defaultLanguage), {
    path: ['defaultLanguage'],
    message: 'Default language must be included in enabled languages',
  });

export type UpdateConfigurationInput = z.infer<typeof UpdateConfigurationSchema>;

export const EmailTemplateKeySchema = z.enum(EMAIL_TEMPLATE_KEYS);

export const EmailTemplateSchema = z.object({
  id: z.string().nullable(),
  key: EmailTemplateKeySchema,
  locale: z.string().min(2).max(10),
  title: z.string(),
  description: z.string(),
  subject: z.string(),
  bodyMjml: z.string(),
  availableVariables: z.array(z.string()),
  updatedAt: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
});

export type EmailTemplateDto = z.infer<typeof EmailTemplateSchema>;

export const EmailTemplatesListResponseSchema = z.object({
  templates: z.array(EmailTemplateSchema),
});

export const UpdateEmailTemplateSchema = z.object({
  subject: z.string().trim().min(1, 'Subject is required').max(300),
  bodyMjml: z.string().trim().min(1, 'MJML body is required').max(100_000),
});

export type UpdateEmailTemplateInput = z.infer<typeof UpdateEmailTemplateSchema>;

export const EmailTemplatePreviewSchema = z.object({
  subject: z.string(),
  html: z.string(),
});

export type EmailTemplatePreview = z.infer<typeof EmailTemplatePreviewSchema>;

export const TestEmailRequestSchema = z
  .object({
    recipientEmail: z.email().optional(),
  })
  .optional();

export const TestEmailResponseSchema = z.object({
  sentTo: z.string(),
  messageId: z.string(),
});
