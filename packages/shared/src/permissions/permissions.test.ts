import { describe, expect, it } from 'vitest';
import {
  canAnswerQuestion,
  canEditQuestion,
  canUserInteract,
  cleanESNAccountsIdForURL,
  formatUserOrigin,
  isAllowedBasedOnRoles,
  isEntityArchived,
  isEntityClosed,
  isEntityDraft,
  matchEsnRole,
  resolveAppRoles,
  sanitizeReturnTo,
} from './index.js';

describe('matchEsnRole & resolveAppRoles', () => {
  it('matches exact roles case-insensitively', () => {
    expect(matchEsnRole('International.President', 'international.president')).toBe(true);
    expect(matchEsnRole('local.member', 'local.regularboardmember')).toBe(false);
  });

  it('matches trailing wildcard prefixes', () => {
    expect(matchEsnRole('international.ab.chair', 'international.ab.*')).toBe(true);
    expect(matchEsnRole('international.ac.member', 'international.ab.*')).toBe(false);
    expect(matchEsnRole('local.regularboardmember', 'local.*')).toBe(true);
  });

  it('matches a * at the start, and at both sides', () => {
    expect(matchEsnRole('NL:country-president', '*:country-president')).toBe(true);
    expect(matchEsnRole('NL:country-president', '*:country-*')).toBe(true);
    expect(matchEsnRole('NL:country-vice_president', '*:country-president')).toBe(false);
    expect(matchEsnRole('NL-AMST-ESN:section-president', '*:country-*')).toBe(false);
    expect(matchEsnRole('anything', '*')).toBe(true);
  });

  it('gives the names of the newer login the same groups as those of the older one', () => {
    for (const [older, newer] of [
      ['International.agmchair', 'BODY:ga-chair'],
      ['International.CNRadmin', 'BODY:ga-administrator'],
      ['International.CNRsecretary', 'BODY:ga-secretary'],
      ['International.AB.Secretary', 'BODY:ab-secretary'],
      ['International.AC.MainAuditor', 'BODY:ac-main_auditor'],
      ['International.president', 'INT:international-president'],
      ['International.vpGovernance', 'INT:international-vp_governance'],
      ['International.vpDevelopment', 'INT:international-vp_development'],
      ['International.treasurer', 'INT:international-treasurer'],
      ['International.externalRelations', 'INT:international-communication'],
      ['International.webProjectAdministrator', 'INT:international-wpa'],
      ['International.boardAlumnus', 'INT:international-board_alumnus'],
      ['International.officeStaff', 'INT:international-staff'],
      ['International.ITChair', 'COMMITTEE:itcom-chair'],
      ['National.regularBoardMember', 'NL:country-regular_board_member'],
      ['National.alumnus', 'NL:country-alumnus'],
      ['Local.regularBoardMember', 'NL-AMST-ESN:section-regular_board_member'],
      ['Local.alumnus', 'NL-AMST-ESN:section-alumnus'],
    ] as const) {
      expect(resolveAppRoles([newer]), newer).toEqual(resolveAppRoles([older]));
      expect(resolveAppRoles([newer]), newer).not.toEqual([]);
    }
    // Said of everybody in the group of the General Assembly, whatever they do there
    expect(resolveAppRoles(['BODY:ga'])).toEqual([]);
  });

  it('resolves all 10 ESN app roles correctly', () => {
    expect(resolveAppRoles(['international.president'])).toEqual([
      'INTERNATIONAL_BOARD',
      'INTERNATIONAL_LEVEL',
    ]);
    expect(resolveAppRoles(['international.officestaff'])).toEqual([
      'INTERNATIONAL_SECRETARIAT',
      'INTERNATIONAL_LEVEL',
    ]);
    expect(resolveAppRoles(['international.cnrsecretary'])).toEqual([
      'INTERNATIONAL_GA_CT',
      'INTERNATIONAL_LEVEL',
    ]);
    expect(resolveAppRoles(['international.ab.member'])).toEqual([
      'INTERNATIONAL_AB',
      'INTERNATIONAL_LEVEL',
    ]);
    expect(resolveAppRoles(['international.ac.treasurer'])).toEqual([
      'INTERNATIONAL_AC',
      'INTERNATIONAL_LEVEL',
    ]);
    expect(resolveAppRoles(['national.regularboardmember'])).toEqual([
      'NATIONAL_BOARD',
      'NATIONAL_LEVEL',
    ]);
    expect(resolveAppRoles(['local.regularboardmember'])).toEqual(['LOCAL_BOARD', 'LOCAL_LEVEL']);
  });

  it('knows every position in the International Board by its name in ESN Accounts', () => {
    for (const position of [
      'president',
      'vpGovernance',
      'vpDevelopment',
      'treasurer',
      'externalRelations',
      'webProjectAdministrator',
    ]) {
      expect(resolveAppRoles([`International.${position}`])).toContain('INTERNATIONAL_BOARD');
    }
    expect(resolveAppRoles(['International.boardAlumnus'])).toEqual(['INTERNATIONAL_LEVEL']);
  });

  it('allows anyone when allowedRoles is empty', () => {
    expect(isAllowedBasedOnRoles([], [])).toBe(true);
    expect(isAllowedBasedOnRoles(['local.member'], ['INTERNATIONAL_BOARD'])).toBe(false);
    expect(isAllowedBasedOnRoles(['local.member'], ['LOCAL_LEVEL'])).toBe(true);
  });
});

describe('entity lifecycle & interaction permissions', () => {
  const now = new Date('2026-06-01T12:00:00Z');

  it('evaluates draft, archived, and request-time willCloseAt closure', () => {
    expect(isEntityDraft({ publishedSince: null }, now)).toBe(true);
    expect(isEntityDraft({ publishedSince: '2026-06-02T00:00:00Z' }, now)).toBe(true);
    expect(isEntityDraft({ publishedSince: '2026-05-01T00:00:00Z' }, now)).toBe(false);

    expect(isEntityArchived({ archivedAt: null })).toBe(false);
    expect(isEntityArchived({ archivedAt: undefined })).toBe(false);
    expect(isEntityArchived({})).toBe(false);
    expect(isEntityArchived({ archivedAt: now })).toBe(true);

    expect(isEntityClosed({ closedAt: null, willCloseAt: null, archivedAt: null }, now)).toBe(
      false,
    );
    expect(isEntityClosed({ willCloseAt: '2026-06-01T11:59:59Z' }, now)).toBe(true);
    expect(isEntityClosed({ willCloseAt: '2026-06-01T12:00:00Z' }, now)).toBe(true);
    expect(isEntityClosed({ willCloseAt: '2026-06-01T12:00:01Z' }, now)).toBe(false);
    expect(isEntityClosed({ closedAt: '2026-05-01T00:00:00Z' }, now)).toBe(true);
    expect(isEntityClosed({ willOpenAt: '2026-06-01T12:00:01Z' }, now)).toBe(true);
    expect(isEntityClosed({ willOpenAt: '2026-06-01T12:00:00Z' }, now)).toBe(false);

    // Invalid date strings fail closed rather than silently remaining open/published
    expect(isEntityDraft({ publishedSince: 'not-a-valid-date' }, now)).toBe(true);
    expect(isEntityClosed({ willCloseAt: 'not-a-valid-date' }, now)).toBe(true);
    expect(
      canAnswerQuestion(
        { type: 'STANDARD', archivedAt: null, acceptAnswersUntil: 'not-a-valid-date' },
        ['subject1'],
        { id: 'subject1', mayActForAll: true },
        now,
      ),
    ).toBe(false);

    for (const invalidArchivedAt of ['not-a-date', 'NaN', new Date(Number.NaN), '']) {
      expect(isEntityArchived({ archivedAt: invalidArchivedAt })).toBe(true);
      expect(
        canAnswerQuestion(
          { type: 'STANDARD', archivedAt: invalidArchivedAt },
          ['subject1'],
          { id: 'subject1', mayActForAll: false },
          now,
        ),
      ).toBe(false);
    }
  });

  it('blocks banned users, drafts, closed entities, and disallowed roles', () => {
    const openEntity = {
      publishedSince: '2026-05-01T00:00:00Z',
      willCloseAt: '2026-06-10T00:00:00Z',
    };
    expect(canUserInteract({ roles: ['local.member'], isBanned: false }, [], openEntity, now)).toBe(
      true,
    );
    expect(canUserInteract({ roles: ['local.member'], isBanned: true }, [], openEntity, now)).toBe(
      false,
    );
    expect(
      canUserInteract(
        { roles: ['local.member'], isBanned: false },
        ['NATIONAL_BOARD'],
        openEntity,
        now,
      ),
    ).toBe(false);
    expect(
      canUserInteract(
        { roles: ['local.member'], isBanned: false },
        [],
        { ...openEntity, willCloseAt: '2026-06-01T10:00:00Z' },
        now,
      ),
    ).toBe(false);
  });

  it('enforces canEditQuestion and canAnswerQuestion rules', () => {
    const openTopic = { publishedSince: '2026-05-01T00:00:00Z' };
    expect(
      canEditQuestion(
        { authorUserId: 'alice', answerCount: 0 },
        openTopic,
        { id: 'alice', mayActForAll: false },
        now,
      ),
    ).toBe(true);
    expect(
      canEditQuestion(
        { authorUserId: 'alice', answerCount: 1 },
        openTopic,
        { id: 'alice', mayActForAll: true },
        now,
      ),
    ).toBe(false);
    expect(
      canEditQuestion(
        { authorUserId: 'alice', answerCount: 0 },
        openTopic,
        { id: 'bob', mayActForAll: false },
        now,
      ),
    ).toBe(false);

    expect(
      canAnswerQuestion(
        { type: 'STANDARD', archivedAt: null, acceptAnswersUntil: '2026-06-02T00:00:00Z' },
        ['subject1'],
        { id: 'subject1', mayActForAll: false },
        now,
      ),
    ).toBe(true);
    expect(
      canAnswerQuestion(
        { type: 'STANDARD', archivedAt: null, acceptAnswersUntil: '2026-05-31T00:00:00Z' },
        ['subject1'],
        { id: 'subject1', mayActForAll: true },
        now,
      ),
    ).toBe(false);
    expect(
      canAnswerQuestion(
        { type: 'LIVE', archivedAt: null },
        ['subject1'],
        { id: 'subject1', mayActForAll: true },
        now,
      ),
    ).toBe(false);
  });
});

describe('formatUserOrigin & cleanESNAccountsIdForURL', () => {
  it('deduplicates when country equals section in both display mode', () => {
    expect(formatUserOrigin({ country: 'Italy', section: 'Italy' }, 'both')).toBe('Italy');
    expect(formatUserOrigin({ country: 'Italy', section: 'ESN Roma' }, 'both')).toBe(
      'Italy - ESN Roma',
    );
    expect(formatUserOrigin({ country: 'Italy', section: 'ESN Roma' }, 'country')).toBe('Italy');
    expect(formatUserOrigin({ country: 'Italy', section: 'ESN Roma' }, 'section')).toBe('ESN Roma');
  });

  it('cleans ESN Accounts username for profile URLs', () => {
    expect(cleanESNAccountsIdForURL('john.doe_1@esn')).toBe('johndoe1esn');
    expect(cleanESNAccountsIdForURL('jane doe')).toBe('jane-doe');
  });
});

describe('sanitizeReturnTo (shared)', () => {
  it('rejects ASCII/C1 control chars, protocol-relative, backslash, and cross-origin URLs and returns strict ASCII', () => {
    for (const bad of [
      '/foo\r\nSet-Cookie: pwn=1',
      '/foo\nbar',
      '/foo\tbar',
      '/foo\0bar',
      '/foo\x7fbar',
      '/foo\u0085bar',
      '/foo\u009bbar',
      '//evil.com/path',
      '/\\evil.com/path',
      ' \u00a0//evil.com',
      'https://evil.com/dashboard',
      'javascript:alert(1)',
    ]) {
      expect(sanitizeReturnTo(bad), `Expected ${JSON.stringify(bad)} to fall back`).toBe(
        '/dashboard',
      );
    }

    for (const safe of [
      '/configurations?tab=access',
      '/foo/\u00a0bar?q=\u00a0#h=a\u00a0b',
      '/Ελλάδα/topics?q=αβγ#sec—1',
    ]) {
      const result = sanitizeReturnTo(safe);
      expect(result.startsWith('/')).toBe(true);
      expect(/^[\x20-\x7e]+$/.test(result)).toBe(true);
    }

    expect(sanitizeReturnTo('/foo/\u00a0bar?q=1#h=a\u00a0b')).toBe('/foo/%C2%A0bar?q=1#h=a%C2%A0b');
    expect(sanitizeReturnTo('/Ελλάδα/topics?q=αβγ#sec—1')).toBe(
      '/%CE%95%CE%BB%CE%BB%CE%AC%CE%B4%CE%B1/topics?q=%CE%B1%CE%B2%CE%B3#sec%E2%80%941',
    );
  });
});
