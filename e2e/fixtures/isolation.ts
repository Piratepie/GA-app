import crypto from 'node:crypto';
import type { ApiClient, ApiResult } from './api-client.js';

export interface MajorityDto {
  id: string;
  name: string;
  needed: { numerator: number; denominator: number } | null;
  isInclusive: boolean;
  countedOver: 'VOTES_FOR_OPTIONS' | 'VOTES_CAST' | 'ALL_VOTES';
}

/** Not one of the defaults, where exactly two thirds is not enough. */
export const AT_LEAST_TWO_THIRDS: MajorityDto = {
  id: 'AT_LEAST_TWO_THIRDS',
  name: 'At least two thirds',
  needed: { numerator: 2, denominator: 3 },
  isInclusive: true,
  countedOver: 'VOTES_FOR_OPTIONS',
};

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
  bannedUsers: string[];
  allowedCountries: string[];
  allowedSections: string[];
  openLoginConfirmed?: boolean;
  roleMapping: Record<string, string[]>;
  majorities: MajorityDto[];
  personalDataRetentionMonths?: number;
  voterAddressMonths?: number;
  unusedAccountMonths?: number | null;
  updatedAt?: string;
}

export function uniqueRunId(prefix = 'e2e'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

const LISTS = ['administrators', 'bannedUsers', 'allowedCountries', 'allowedSections'] as const;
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

/** The ready-made roles that only manage Home or the calls. */
export const MANAGER_ROLES = ['role-dashboard-managers', 'role-opportunities-managers'] as const;

/** Adds one person to a ready-made permission role, or takes them out. */
export async function setRoleMember(
  adminClient: ApiClient,
  roleId: string,
  userId: string,
  isMember: boolean,
): Promise<void> {
  const list = await adminClient.get<{
    roles: { id: string; name: string; members: { id: string }[] }[];
  }>('/api/v1/permission-roles');
  const role = list.body.roles.find(({ id }) => id === roleId);
  if (!role) throw new Error(`There is no role "${roleId}"`);
  const others = role.members.map(({ id }) => id).filter((id) => id !== userId);
  const res = await adminClient.put(`/api/v1/permission-roles/${roleId}`, {
    ...role,
    members: isMember ? [...others, userId] : others,
  });
  if (res.status !== 200) throw new Error(`Could not save "${roleId}": ${res.rawText}`);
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
  if (wanted.majorities) {
    changes.majorities = { from: current.majorities, to: wanted.majorities };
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

/** The settings have this majority during `fn`. A ballot that `fn` saves keeps its own copy. */
export async function withMajority<T>(
  adminClient: ApiClient,
  majority: MajorityDto,
  fn: () => Promise<T>,
): Promise<T> {
  return withConfigBackup(adminClient, async ({ majorities }) => {
    const res = await patchConfig(adminClient, { majorities: [...majorities, majority] });
    if (res.status !== 200) throw new Error(`Failed to add a majority: ${res.rawText}`);
    return fn();
  });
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
