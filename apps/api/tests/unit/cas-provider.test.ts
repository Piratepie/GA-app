import { describe, expect, it } from 'vitest';
import { CasProvider } from '../../src/core/auth/cas-provider.js';
import { sanitizeReturnTo } from '../../src/core/auth/session-service.js';

describe('CasProvider XML validation', () => {
  it('parses /p3/serviceValidate with multiple cas:roles and preserves leading zeros in cas:sc', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationSuccess>
    <cas:user>John.Doe</cas:user>
    <cas:attributes>
      <cas:mail>john.doe@esn.org</cas:mail>
      <cas:sc>0042</cas:sc>
      <cas:first>John</cas:first>
      <cas:last>Doe</cas:last>
      <cas:roles>international.president</cas:roles>
      <cas:roles>national.regularboardmember</cas:roles>
      <cas:section>ESN Brussels</cas:section>
      <cas:country>Belgium</cas:country>
      <cas:picture></cas:picture>
    </cas:attributes>
  </cas:authenticationSuccess>
</cas:serviceResponse>`;

    let requestedUrl = '';
    const provider = new CasProvider({
      casUrl: 'https://accounts.esn.org/cas',
      validatePath: '/p3/serviceValidate',
      fetchFn: async (input) => {
        requestedUrl = String(input);
        return new Response(xml, { status: 200 });
      },
    });

    const profile = await provider.validateCallback(
      new URLSearchParams({ ticket: 'ST-123' }),
      'http://localhost:3000/api/v1/auth/cas/callback',
    );

    expect(requestedUrl).toContain('/p3/serviceValidate?');
    expect(profile.userId).toBe('john.doe');
    expect(profile.sectionCode).toBe('0042');
    expect(profile.roles).toEqual(['international.president', 'national.regularboardmember']);
    expect(profile.avatarUrl).toBeNull();
  });

  it('parses /serviceValidate with a single cas:roles element as a 1-item array', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationSuccess>
    <cas:user>SINGLE_ROLE</cas:user>
    <cas:attributes>
      <cas:mail>single@esn.org</cas:mail>
      <cas:sc>NL-AMST-ESN</cas:sc>
      <cas:first>Single</cas:first>
      <cas:last>Role</cas:last>
      <cas:roles>local.member</cas:roles>
      <cas:section>ESN Amsterdam</cas:section>
      <cas:country>Netherlands</cas:country>
    </cas:attributes>
  </cas:authenticationSuccess>
</cas:serviceResponse>`;

    const provider = new CasProvider({
      casUrl: 'https://accounts.esn.org/cas/',
      validatePath: '/serviceValidate',
      fetchFn: async () => new Response(xml, { status: 200 }),
    });

    const profile = await provider.validateCallback(
      new URLSearchParams({ ticket: 'ST-456' }),
      'http://localhost:3000/api/v1/auth/cas/callback',
    );

    expect(profile.userId).toBe('single_role');
    expect(profile.roles).toEqual(['local.member']);
  });

  it('rejects missing ticket and CAS authenticationFailure XML with 401', async () => {
    const failureXml = `<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
      <cas:authenticationFailure code="INVALID_TICKET">Ticket expired</cas:authenticationFailure>
    </cas:serviceResponse>`;

    const provider = new CasProvider({
      casUrl: 'https://accounts.esn.org/cas',
      validatePath: '/p3/serviceValidate',
      fetchFn: async () => new Response(failureXml, { status: 200 }),
    });

    await expect(
      provider.validateCallback(new URLSearchParams(), 'http://localhost:3000/callback'),
    ).rejects.toMatchObject({ status: 401, code: 'CAS_VALIDATION_FAILED' });

    await expect(
      provider.validateCallback(
        new URLSearchParams({ ticket: 'ST-BAD' }),
        'http://localhost:3000/callback',
      ),
    ).rejects.toMatchObject({ status: 401, code: 'CAS_VALIDATION_FAILED' });
  });

  it('rejects DTD/ENTITY declarations, self-closing authenticationFailure, and truncated XML', async () => {
    const payloads = [
      `<!DOCTYPE foo [ <!ENTITY spoof "admin"> ]>
       <cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
         <cas:authenticationSuccess><cas:user>&spoof;</cas:user></cas:authenticationSuccess>
       </cas:serviceResponse>`,
      `<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
         <cas:authenticationFailure/>
         <cas:authenticationSuccess><cas:user>admin</cas:user></cas:authenticationSuccess>
       </cas:serviceResponse>`,
      `<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas"><cas:authenticationSuccess><cas:user>admin</cas:user>`,
    ];

    for (const xml of payloads) {
      const provider = new CasProvider({
        casUrl: 'https://accounts.esn.org/cas',
        validatePath: '/p3/serviceValidate',
        fetchFn: async () => new Response(xml, { status: 200 }),
      });

      await expect(
        provider.validateCallback(
          new URLSearchParams({ ticket: 'ST-ADV' }),
          'http://localhost:3000/callback',
        ),
      ).rejects.toMatchObject({ status: 401, code: 'CAS_VALIDATION_FAILED' });
    }
  });

  it('decodes only the 5 standard predefined XML entities in a single pass without enabling DTD/custom entity expansion', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationSuccess>
    <cas:user>O&apos;Connor</cas:user>
    <cas:attributes>
      <cas:mail>o&apos;connor@esn.org</cas:mail>
      <cas:sc>IE-DUB</cas:sc>
      <cas:first>O&apos;Connor &amp; Co</cas:first>
      <cas:last>&quot;quoted&quot;</cas:last>
      <cas:roles>local.&lt;dept&gt;</cas:roles>
      <cas:roles>&amp;lt;no-double-decode&amp;gt;</cas:roles>
      <cas:section>Arts &amp; Crafts &custom;</cas:section>
      <cas:country>Ireland</cas:country>
      <cas:picture>https://accounts.esn.org/avatar?a=1&amp;b=2</cas:picture>
    </cas:attributes>
  </cas:authenticationSuccess>
</cas:serviceResponse>`;

    const provider = new CasProvider({
      casUrl: 'https://accounts.esn.org/cas',
      validatePath: '/p3/serviceValidate',
      fetchFn: async () => new Response(xml, { status: 200 }),
    });

    const profile = await provider.validateCallback(
      new URLSearchParams({ ticket: 'ST-ENT' }),
      'http://localhost:3000/api/v1/auth/cas/callback',
    );

    expect(profile.userId).toBe("o'connor");
    expect(profile.email).toBe("o'connor@esn.org");
    expect(profile.firstName).toBe("O'Connor & Co");
    expect(profile.lastName).toBe('"quoted"');
    expect(profile.roles).toEqual(['local.<dept>', '&lt;no-double-decode&gt;']);
    expect(profile.section).toBe('Arts & Crafts &custom;');
    expect(profile.avatarUrl).toBe('https://accounts.esn.org/avatar?a=1&b=2');
  });
});

describe('sanitizeReturnTo', () => {
  it('allows relative app paths, percent-encodes non-ASCII to strict ASCII, and rejects ASCII/C1 controls, protocol-relative, and cross-origin URLs', () => {
    expect(sanitizeReturnTo('/configurations?tab=access')).toBe('/configurations?tab=access');
    expect(sanitizeReturnTo('  /profile  ')).toBe('/profile');
    expect(sanitizeReturnTo('/foo/\u00a0bar?q=\u00a0#h=a\u00a0b')).toBe(
      '/foo/%C2%A0bar?q=%C2%A0#h=a%C2%A0b',
    );
    expect(sanitizeReturnTo('/Ελλάδα/topics?q=αβγ#sec—1')).toBe(
      '/%CE%95%CE%BB%CE%BB%CE%AC%CE%B4%CE%B1/topics?q=%CE%B1%CE%B2%CE%B3#sec%E2%80%941',
    );

    for (const encoded of [
      sanitizeReturnTo('/foo/\u00a0bar?q=\u00a0#h=a\u00a0b'),
      sanitizeReturnTo('/Ελλάδα/topics?q=αβγ#sec—1'),
    ]) {
      expect(/^[\x20-\x7e]+$/.test(encoded)).toBe(true);
    }

    for (const bad of [
      '/foo\r\nSet-Cookie: pwn=1',
      '/foo\nX-Injected: 1',
      '/foo\tbar',
      '/foo\0bar',
      '/foo\x7fbar',
      '/foo\u0085bar',
      '/foo\u009bbar',
      '//evil.example/path',
      '/\\evil.example',
      'https://evil.example/dashboard',
    ]) {
      expect(sanitizeReturnTo(bad)).toBe('/dashboard');
    }
  });
});

describe('host cookie helpers and requireOpportunityEditor ban guard', () => {
  it('applies __Host- prefix and Secure flag when APP_ORIGIN is https or NODE_ENV is production', async () => {
    const { formatHostCookieName, hostCookieOptions } = await import(
      '../../src/core/permissions/middleware.js'
    );
    const httpEnv = {
      NODE_ENV: 'development',
      APP_ORIGIN: 'http://localhost:5173',
    } as Parameters<typeof hostCookieOptions>[0];
    const httpsEnv = {
      NODE_ENV: 'development',
      APP_ORIGIN: 'https://ga.esn.org',
    } as Parameters<typeof hostCookieOptions>[0];
    const prodEnv = {
      NODE_ENV: 'production',
      APP_ORIGIN: 'http://internal:3000',
    } as Parameters<typeof hostCookieOptions>[0];

    expect(hostCookieOptions(httpEnv)).toEqual({
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
    });
    expect(formatHostCookieName('ga_session', httpEnv)).toBe('ga_session');
    expect(formatHostCookieName('ga_rehearsal', httpEnv)).toBe('ga_rehearsal');

    expect(hostCookieOptions(httpsEnv)).toEqual({
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      secure: true,
      prefix: 'host',
    });
    expect(formatHostCookieName('ga_session', httpsEnv)).toBe('__Host-ga_session');
    expect(formatHostCookieName('ga_rehearsal', httpsEnv)).toBe('__Host-ga_rehearsal');
    expect(formatHostCookieName('ga_session', prodEnv)).toBe('__Host-ga_session');
  });

  it('rejects banned users in requireOpportunityEditor even if they have opportunities.manage or OpportunityManager row', async () => {
    const { Hono } = await import('hono');
    const { requireOpportunityEditor } = await import('../../src/core/permissions/middleware.js');
    const { AppError } = await import('../../src/core/errors.js');
    const app = new Hono();

    app.use('*', async (c, next) => {
      c.set(
        'user' as never,
        {
          id: 'banned_mgr',
          isBanned: true,
          permissions: new Set(['opportunities.manage']),
        } as never,
      );
      await next();
    });
    app.get('/opportunities/:id', requireOpportunityEditor('id') as never, (c) =>
      c.json({ ok: true }),
    );
    app.onError((err, c) => {
      if (err instanceof AppError) {
        return c.json({ error: { code: err.code } }, err.status);
      }
      throw err;
    });

    const res = await app.request('/opportunities/opp-1');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: 'USER_BANNED' } });
  });
});
