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

export function uniqueRunId(prefix = 'e2e'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

const LISTS = [
  'administrators',
  'dashboardManagers',
  'opportunitiesManagers',
  'bannedUsers',
  'allowedCountries',
  'allowedSections',
] as const;
/** What the server works out itself. */
const READ_ONLY = [
  'appLogoUrl',
  'appLogoDarkUrl',
  'authProviders',
  'equalVoteShare',
  'teamAdministrators',
  'personalDataDeletionFrom',
  'updatedAt',
];

export async function getAdminConfig(adminClient: ApiClient): Promise<AdminConfigurationDto> {
  const res = await adminClient.get<AdminConfigurationDto>('/api/v1/configurations');
  if (res.status !== 200) {
    throw new Error(`GET /api/v1/configurations failed (${res.status}): ${res.rawText}`);
  }
  return res.body;
}

/** Sends the wanted settings. A list becomes the names to add and remove to end up with it. */
export async function patchConfig(
  adminClient: ApiClient,
  wanted: Partial<AdminConfigurationDto>,
): Promise<ApiResult<AdminConfigurationDto>> {
  const current = await getAdminConfig(adminClient);
  const changes: Record<string, unknown> = { ...wanted };
  for (const key of READ_ONLY) delete changes[key];
  for (const key of LISTS) {
    const names = wanted[key];
    if (names) {
      changes[key] = { add: names, remove: current[key].filter((name) => !names.includes(name)) };
    }
  }
  // Taking away the last country or section has to be confirmed
  const limits = (config: Partial<AdminConfigurationDto>) =>
    (config.allowedCountries ?? current.allowedCountries).length +
    (config.allowedSections ?? current.allowedSections).length;
  if (limits(current) > 0 && limits(wanted) === 0) {
    const { allowedCountries, allowedSections } = changes;
    await adminClient.patch('/api/v1/configurations', {
      allowedCountries,
      allowedSections,
      openLoginConfirmed: true,
    });
    changes.openLoginConfirmed ??= current.openLoginConfirmed;
  }
  return adminClient.patch<AdminConfigurationDto>('/api/v1/configurations', changes);
}

/**
 * RAII guard that snapshots AppConfiguration before executing `fn` and restores it in `finally`.
 */
export async function withConfigBackup<T>(
  adminClient: ApiClient,
  fn: (originalConfig: AdminConfigurationDto) => Promise<T>,
): Promise<T> {
  const snapshot = await getAdminConfig(adminClient);
  let result: T | undefined;
  let caughtError: unknown;
  let didThrow = false;

  try {
    result = await fn(snapshot);
  } catch (err: unknown) {
    caughtError = err;
    didThrow = true;
  }

  const restoreRes = await patchConfig(adminClient, snapshot);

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
