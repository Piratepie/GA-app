import crypto from 'node:crypto';
import type { ApiClient, ApiResult } from './api-client.js';

export interface VotingRulesDto {
  excludeAbstentions: boolean;
  simpleStrict: boolean;
  twoThirdsInclusive: boolean;
}

export interface AdminConfigurationDto {
  appTitle: string;
  appSubtitle: string;
  supportEmail: string;
  appLogoMediaId: string | null;
  appLogoUrl?: string | null;
  appLogoDarkMediaId: string | null;
  appLogoDarkUrl?: string | null;
  timezone: string;
  usersOriginDisplay: 'country' | 'section' | 'both';
  hideQATopics: boolean;
  hideOpportunities: boolean;
  hideVoting: boolean;
  hideAgenda: boolean;
  hideProposals: boolean;
  gaRules: Record<string, unknown>;
  hideBadges: boolean;
  hidePush: boolean;
  enabledLanguages: string[];
  defaultLanguage: string;
  votingEntityLabel: string;
  privacyPolicyUrl: string;
  legalEntityName: string;
  authProviders?: { cas: boolean; oauth: boolean; dev: boolean };
  administrators: string[];
  dashboardManagers: string[];
  opportunitiesManagers: string[];
  bannedUsers: string[];
  allowedCountries: string[];
  allowedSections: string[];
  openLoginConfirmed?: boolean;
  roleMapping: Record<string, string[]>;
  votingRules: VotingRulesDto;
  personalDataRetentionMonths?: number;
  voterAddressMonths?: number;
  unusedAccountMonths?: number | null;
  updatedAt?: string;
}

export type UpdateConfigurationPayload = Omit<
  AdminConfigurationDto,
  'appLogoUrl' | 'appLogoDarkUrl' | 'authProviders' | 'updatedAt'
>;

export function uniqueRunId(prefix = 'e2e'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export function toUpdateConfigurationPayload(
  cfg: AdminConfigurationDto,
): UpdateConfigurationPayload {
  return {
    appTitle: cfg.appTitle,
    appSubtitle: cfg.appSubtitle,
    supportEmail: cfg.supportEmail,
    appLogoMediaId: cfg.appLogoMediaId,
    appLogoDarkMediaId: cfg.appLogoDarkMediaId,
    timezone: cfg.timezone,
    usersOriginDisplay: cfg.usersOriginDisplay,
    hideQATopics: cfg.hideQATopics,
    hideOpportunities: cfg.hideOpportunities,
    hideVoting: cfg.hideVoting,
    hideAgenda: cfg.hideAgenda,
    hideProposals: cfg.hideProposals,
    gaRules: cfg.gaRules,
    hideBadges: cfg.hideBadges,
    hidePush: cfg.hidePush,
    enabledLanguages: [...cfg.enabledLanguages],
    defaultLanguage: cfg.defaultLanguage,
    votingEntityLabel: cfg.votingEntityLabel,
    privacyPolicyUrl: cfg.privacyPolicyUrl,
    legalEntityName: cfg.legalEntityName,
    administrators: [...cfg.administrators],
    dashboardManagers: [...cfg.dashboardManagers],
    opportunitiesManagers: [...cfg.opportunitiesManagers],
    bannedUsers: [...cfg.bannedUsers],
    allowedCountries: [...cfg.allowedCountries],
    allowedSections: [...cfg.allowedSections],
    roleMapping: Object.fromEntries(Object.entries(cfg.roleMapping).map(([k, v]) => [k, [...v]])),
    votingRules: { ...cfg.votingRules },
    personalDataRetentionMonths: cfg.personalDataRetentionMonths,
    voterAddressMonths: cfg.voterAddressMonths,
    unusedAccountMonths: cfg.unusedAccountMonths,
  };
}

export async function getAdminConfig(adminClient: ApiClient): Promise<AdminConfigurationDto> {
  const res = await adminClient.get<AdminConfigurationDto>('/api/v1/configurations');
  if (res.status !== 200) {
    throw new Error(`GET /api/v1/configurations failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

/**
 * Merges a partial configuration patch onto the current full AdminConfiguration and PUTs it.
 */
export async function patchConfig(
  adminClient: ApiClient,
  patch: Partial<UpdateConfigurationPayload>,
): Promise<ApiResult<AdminConfigurationDto>> {
  const current = await getAdminConfig(adminClient);
  const merged: UpdateConfigurationPayload = {
    ...toUpdateConfigurationPayload(current),
    ...patch,
  };
  return adminClient.put<AdminConfigurationDto>('/api/v1/configurations', merged);
}

/**
 * RAII guard that snapshots AppConfiguration before executing `fn` and restores it in `finally`.
 */
export async function withConfigBackup<T>(
  adminClient: ApiClient,
  fn: (originalConfig: AdminConfigurationDto) => Promise<T>,
): Promise<T> {
  const snapshot = await getAdminConfig(adminClient);
  const restorePayload = toUpdateConfigurationPayload(snapshot);
  let result: T | undefined;
  let caughtError: unknown;
  let didThrow = false;

  try {
    result = await fn(snapshot);
  } catch (err: unknown) {
    caughtError = err;
    didThrow = true;
  }

  const restoreRes = await adminClient.put<AdminConfigurationDto>(
    '/api/v1/configurations',
    restorePayload,
  );

  if (didThrow) {
    throw caughtError;
  }
  if (restoreRes.status !== 200) {
    throw new Error(
      `Failed to restore AppConfiguration in withConfigBackup (${restoreRes.status}): ${restoreRes.rawText}`,
    );
  }
  return result as T;
}

/**
 * RAII guard that restores an EmailTemplate back to its default (or prior state) in `finally`.
 */
export async function withTemplateBackup<T>(
  adminClient: ApiClient,
  key: string,
  locale: string,
  fn: () => Promise<T>,
): Promise<T> {
  const path = `/api/v1/configurations/email-templates/${encodeURIComponent(key)}/${encodeURIComponent(locale)}`;
  const before = await adminClient.get<{ subject: string; bodyMjml: string }>(path);
  if (before.status !== 200) {
    throw new Error(
      `GET ${path} failed in withTemplateBackup (${before.status}): ${before.rawText}`,
    );
  }

  const snapshot = {
    subject: before.body.subject,
    bodyMjml: before.body.bodyMjml,
  };
  let result: T | undefined;
  let caughtError: unknown;
  let didThrow = false;

  try {
    result = await fn();
  } catch (err: unknown) {
    caughtError = err;
    didThrow = true;
  }

  const restoreRes = await adminClient.put(path, snapshot);

  if (didThrow) {
    throw caughtError;
  }
  if (restoreRes.status !== 200 && restoreRes.status !== 204) {
    throw new Error(
      `Failed to restore email template ${key}/${locale} in withTemplateBackup (${restoreRes.status}): ${restoreRes.rawText}`,
    );
  }
  return result as T;
}
