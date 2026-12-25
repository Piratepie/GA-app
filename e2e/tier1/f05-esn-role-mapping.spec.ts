import type { AuthUserDto } from '../fixtures/index.js';
import {
  ALL_USER_ROLES,
  expect,
  getAdminConfig,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F05: ESN Accounts Role Mapping', () => {
    test('T1-F05-01: Default roleMapping defines all 10 standard ESN app roles @m1', async ({
      adminClient,
    }) => {
      const cfg = await getAdminConfig(adminClient);
      for (const roleKey of ALL_USER_ROLES) {
        expect(Array.isArray(cfg.roleMapping[roleKey])).toBe(true);
        expect((cfg.roleMapping[roleKey] ?? []).length).toBeGreaterThan(0);
      }
      expect(cfg.roleMapping.INTERNATIONAL_AB).toContain('international.ab.*');
      expect(cfg.roleMapping.LOCAL_BOARD).toContain('local.regularboardmember');
    });

    test('T1-F05-02: GET /api/v1/auth/me resolves exact match and trailing-* prefix match for delegate_nl @m1', async ({
      clientAs,
    }) => {
      const delClient = await clientAs('delegateNL');
      const me = await delClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(me.status).toBe(200);
      expect(me.body.appRoles).toContain('LOCAL_BOARD');
      expect(me.body.appRoles).toContain('LOCAL_LEVEL');
      expect(me.body.appRoles).not.toContain('NATIONAL_LEVEL');
      expect(me.body.appRoles).not.toContain('INTERNATIONAL_BOARD');
    });

    test('T1-F05-03: Multi-level ESN roles resolve across international and national wildcards @m1', async ({
      clientAs,
    }) => {
      const scrutClient = await clientAs('scrutineer');
      const me = await scrutClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(me.status).toBe(200);
      expect(me.body.appRoles).toContain('INTERNATIONAL_LEVEL');
      expect(me.body.appRoles).toContain('NATIONAL_BOARD');
      expect(me.body.appRoles).toContain('NATIONAL_LEVEL');
      expect(me.body.appRoles).not.toContain('INTERNATIONAL_GA_CT');
      expect(me.body.appRoles).not.toContain('INTERNATIONAL_AC');
      expect(me.body.appRoles).not.toContain('INTERNATIONAL_BOARD');
    });

    test('T1-F05-04: Admin updates roleMapping with custom NO pattern and it takes effect immediately @m1', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const bannedClient = await clientAs('bannedUser');
        const before = await bannedClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(before.status).toBe(200);
        expect(before.body.appRoles).not.toContain('NATIONAL_BOARD');

        const update = await patchConfig(adminClient, {
          roleMapping: {
            ...orig.roleMapping,
            NATIONAL_BOARD: [...(orig.roleMapping.NATIONAL_BOARD ?? []), 'local.member'],
          },
        });
        expect(update.status).toBe(200);

        const after = await bannedClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(after.status).toBe(200);
        expect(after.body.appRoles).toContain('NATIONAL_BOARD');
      });
    });

    test('T1-F05-05: Case-insensitive role mapping resolves mixed-case patterns cleanly @m1 @cas', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const update = await patchConfig(adminClient, {
          roleMapping: {
            ...orig.roleMapping,
            LOCAL_BOARD: ['LOCAL.RegularBoardMember'],
            NATIONAL_BOARD: ['National.RegularBoardMember'],
          },
        });
        expect(update.status).toBe(200);

        const delClient = await clientAs('delegateNL', 'cas');
        const delMe = await delClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(delMe.status).toBe(200);
        expect(delMe.body.appRoles).toContain('LOCAL_BOARD');

        const dashClient = await clientAs('dashboardMgr', 'cas');
        const dashMe = await dashClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(dashMe.status).toBe(200);
        expect(dashMe.body.appRoles).toContain('NATIONAL_BOARD');
      });
    });
  });
