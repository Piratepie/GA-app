import {
  ESN_DEFAULT_ROLE_MAP,
  type RoleMapping,
  USER_ROLES,
  type UserRole,
} from '../constants/index.js';
import type { UsersOriginDisplay } from '../schemas/configurations.js';

export interface ClosableEntity {
  publishedSince?: Date | string | null;
  willOpenAt?: Date | string | null;
  closedAt?: Date | string | null;
  willCloseAt?: Date | string | null;
  archivedAt?: Date | string | null;
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Capitals do not matter. A `*` at the start or the end of the pattern stands for anything. */
export function matchEsnRole(userRole: string, pattern: string): boolean {
  const role = userRole.trim().toLowerCase();
  const wanted = pattern.trim().toLowerCase();
  if (!role || !wanted) return false;
  const text = wanted.replace(/^\*|\*$/g, '');
  const openStart = wanted.startsWith('*');
  const openEnd = wanted.endsWith('*');
  if (openStart && openEnd) return role.includes(text);
  if (openStart) return role.endsWith(text);
  if (openEnd) return role.startsWith(text);
  return role === wanted;
}

export function resolveAppRoles(
  rawEsnRoles: readonly string[],
  roleMap: RoleMapping = ESN_DEFAULT_ROLE_MAP,
): UserRole[] {
  const matched: UserRole[] = [];
  for (const appRole of USER_ROLES) {
    const patterns = roleMap[appRole] ?? [];
    const hasMatch = rawEsnRoles.some((raw) =>
      patterns.some((pattern) => matchEsnRole(raw, pattern)),
    );
    if (hasMatch) {
      matched.push(appRole);
    }
  }
  return matched;
}

export function isAllowedBasedOnRoles(
  rawEsnRoles: readonly string[],
  allowedRoles: readonly UserRole[],
  roleMap: RoleMapping = ESN_DEFAULT_ROLE_MAP,
): boolean {
  if (allowedRoles.length === 0) return true;
  const userAppRoles = resolveAppRoles(rawEsnRoles, roleMap);
  return allowedRoles.some((role) => userAppRoles.includes(role));
}

export function isEntityDraft(
  entity: { publishedSince?: Date | string | null },
  now: Date = new Date(),
): boolean {
  const published = toDate(entity.publishedSince);
  if (!published) return true;
  return published.getTime() > now.getTime();
}

export function isEntityArchived(entity: { archivedAt?: Date | string | null }): boolean {
  return entity.archivedAt != null;
}

/**
 * Request-time closed check, so that `willOpenAt` and `willCloseAt` work even before the pg-boss
 * sweep runs. Something that still has to open counts as closed.
 */
export function isEntityClosed(entity: ClosableEntity, now: Date = new Date()): boolean {
  if (entity.archivedAt != null) return true;
  if (entity.closedAt != null) return true;
  if (entity.willOpenAt != null) {
    const willOpen = toDate(entity.willOpenAt);
    if (willOpen === null || willOpen.getTime() > now.getTime()) return true;
  }
  if (entity.willCloseAt != null) {
    const willClose = toDate(entity.willCloseAt);
    if (willClose === null || willClose.getTime() <= now.getTime()) return true;
  }
  return false;
}

export function canUserInteract(
  user: { roles: readonly string[]; isBanned: boolean },
  allowedRoles: readonly UserRole[],
  entity: ClosableEntity,
  now: Date = new Date(),
  roleMap: RoleMapping = ESN_DEFAULT_ROLE_MAP,
): boolean {
  if (user.isBanned) return false;
  if (isEntityDraft(entity, now)) return false;
  if (isEntityClosed(entity, now)) return false;
  return isAllowedBasedOnRoles(user.roles, allowedRoles, roleMap);
}

export function canEditQuestion(
  question: { authorUserId: string; answerCount: number },
  topic: ClosableEntity,
  user: { id: string; mayActForAll: boolean },
  now: Date = new Date(),
): boolean {
  if (isEntityClosed(topic, now)) return false;
  if (question.answerCount > 0) return false;
  return user.mayActForAll || question.authorUserId.toLowerCase() === user.id.toLowerCase();
}

export function canAnswerQuestion(
  topic: {
    type: 'STANDARD' | 'LIVE';
    archivedAt?: Date | string | null;
    acceptAnswersUntil?: Date | string | null;
  },
  subjectUserIds: readonly string[],
  user: { id: string; mayActForAll: boolean },
  now: Date = new Date(),
): boolean {
  if (topic.type !== 'STANDARD') return false;
  if (isEntityArchived(topic)) return false;
  if (topic.acceptAnswersUntil != null) {
    const acceptUntil = toDate(topic.acceptAnswersUntil);
    if (acceptUntil === null || acceptUntil.getTime() < now.getTime()) return false;
  }
  if (user.mayActForAll) return true;
  const uid = user.id.toLowerCase();
  return subjectUserIds.some((sid) => sid.toLowerCase() === uid);
}

export function formatUserOrigin(
  user: { country?: string | null; section?: string | null },
  display: UsersOriginDisplay,
): string {
  const country = (user.country ?? '').trim();
  const section = (user.section ?? '').trim();
  if (display === 'country') {
    return country || section;
  }
  if (display === 'section') {
    return section || country;
  }
  if (!country) return section;
  if (!section) return country;
  if (country.toLowerCase() === section.toLowerCase()) {
    return country;
  }
  return `${country} - ${section}`;
}

export function cleanESNAccountsIdForURL(id: string): string {
  return id.replace(/[._@]/g, '').replace(/\s/g, '-');
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

function isStrictPrintableAscii(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code > 0x7e) {
      return false;
    }
  }
  return true;
}

/**
 * Validates and normalizes an application-relative returnTo path.
 * Rejects ASCII/C1 control characters, backslashes, protocol-relative, and cross-origin URLs,
 * and returns a strictly printable ASCII path/query/hash suitable for HTTP Location headers.
 */
export function sanitizeReturnTo(raw: string | undefined | null): string {
  if (!raw || hasControlChar(raw)) return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/dashboard';
  }
  try {
    const parsed = new URL(trimmed, 'https://placeholder.invalid');
    if (
      parsed.origin !== 'https://placeholder.invalid' ||
      !parsed.pathname.startsWith('/') ||
      parsed.pathname.startsWith('//')
    ) {
      return '/dashboard';
    }
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    return isStrictPrintableAscii(normalized) ? normalized : '/dashboard';
  } catch {
    return '/dashboard';
  }
}
