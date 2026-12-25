import { ESN_DEFAULT_ROLE_MAP } from '@ga-app/shared';
import { describe, expect, it, vi } from 'vitest';
import { withPermissions } from '../../src/core/permissions/effective.js';
import type { PrismaClient, User } from '../../src/generated/prisma/client.js';

function makeUser(overrides: Partial<User> = {}): User {
  const now = new Date();
  return {
    id: 'delegate_nl',
    oauthSubject: null,
    email: 'delegate@esn.nl',
    firstName: 'Ada',
    lastName: 'Lovelace',
    roles: [],
    sectionCode: 'NL-AMS',
    section: 'ESN Amsterdam',
    country: 'NL',
    avatarUrl: null,
    isAdmin: false,
    isDashboardManager: false,
    isOpportunitiesManager: false,
    isBanned: false,
    bannedAt: null,
    emailNotificationsEnabled: true,
    mutedNotifications: [],
    preferredLocale: null,
    lastLoginAt: now,
    removalNoticeSentAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('withPermissions', () => {
  it('skips the appConfiguration query when the user has no ESN roles', async () => {
    const findRoles = vi.fn().mockResolvedValue([
      {
        permissions: ['topics.manage'],
        esnRoles: [],
        members: [{ userId: 'delegate_nl' }],
      },
      {
        permissions: ['agenda.manage'],
        esnRoles: ['ib'],
        members: [],
      },
    ]);
    const findConfig = vi.fn();
    const prisma = {
      permissionRole: { findMany: findRoles },
      appConfiguration: { findUnique: findConfig },
    } as unknown as PrismaClient;

    const current = await withPermissions(prisma, makeUser({ roles: [] }));

    expect(findRoles).toHaveBeenCalledTimes(1);
    expect(findConfig).not.toHaveBeenCalled();
    expect(current.permissions.has('topics.manage')).toBe(true);
    expect(current.permissions.has('agenda.manage')).toBe(false);
  });

  it('loads permissionRole and appConfiguration in parallel when the user has ESN roles', async () => {
    let configStartedBeforeRolesFinished = false;
    let resolveRoles!: (value: unknown) => void;
    const rolesPromise = new Promise((resolve) => {
      resolveRoles = resolve;
    });

    const findRoles = vi.fn().mockReturnValue(rolesPromise);
    const findConfig = vi.fn().mockImplementation(async () => {
      configStartedBeforeRolesFinished = true;
      return {
        roleMapping: {
          ...ESN_DEFAULT_ROLE_MAP,
          INTERNATIONAL_BOARD: ['international.board'],
        },
      };
    });
    const prisma = {
      permissionRole: { findMany: findRoles },
      appConfiguration: { findUnique: findConfig },
    } as unknown as PrismaClient;

    const pending = withPermissions(prisma, makeUser({ roles: ['international.board'] }));
    // Flush microtasks so both queries start before rolesPromise resolves
    await Promise.resolve();
    expect(configStartedBeforeRolesFinished).toBe(true);

    resolveRoles([
      {
        permissions: ['agenda.manage'],
        esnRoles: ['INTERNATIONAL_BOARD'],
        members: [],
      },
    ]);
    const current = await pending;

    expect(findRoles).toHaveBeenCalledTimes(1);
    expect(findConfig).toHaveBeenCalledTimes(1);
    expect(current.permissions.has('agenda.manage')).toBe(true);
  });
});
