import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_USERS = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'users.json'), 'utf8'),
);

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(value) {
  return escapeXml(value);
}

function buildSuccessXml(user) {
  const roleTags = (user.roles ?? [])
    .map((role) => `      <cas:roles>${escapeXml(role)}</cas:roles>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationSuccess>
    <cas:user>${escapeXml(user.username)}</cas:user>
    <cas:attributes>
      <cas:mail>${escapeXml(user.email)}</cas:mail>
      <cas:sc>${escapeXml(user.sc)}</cas:sc>
      <cas:first>${escapeXml(user.first)}</cas:first>
      <cas:last>${escapeXml(user.last)}</cas:last>
${roleTags}
      <cas:section>${escapeXml(user.section)}</cas:section>
      <cas:country>${escapeXml(user.country)}</cas:country>
      <cas:picture>${escapeXml(user.picture ?? '')}</cas:picture>
    </cas:attributes>
  </cas:authenticationSuccess>
</cas:serviceResponse>
`;
}

function buildFailureXml(code, message) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationFailure code="${escapeXml(code)}">${escapeXml(message)}</cas:authenticationFailure>
</cas:serviceResponse>
`;
}

function appendTicketToService(serviceUrl, ticket) {
  const target = new URL(serviceUrl);
  target.searchParams.set('ticket', ticket);
  return target.toString();
}

/** `form` holds what the login has to remember: the service for CAS, the request for OAuth. */
function renderLoginHtml(users, { protocol = 'CAS', action = '/login', form }, errorMessage = '') {
  const hiddenFields = Object.entries(form)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}" />`)
    .join('\n        ');
  const buttons = users
    .map(
      (u) => `
      <form method="POST" action="${action}" style="margin: 0;">
        ${hiddenFields}
        <input type="hidden" name="username" value="${escapeHtml(u.username)}" />
        <button type="submit" data-testid="fake-cas-user-${escapeHtml(u.username)}" style="width:100%;text-align:left;padding:12px 16px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;color:#0f172a;cursor:pointer;font-size:14px;">
          <strong>${escapeHtml(u.first)} ${escapeHtml(u.last)}</strong> (<code>${escapeHtml(u.username)}</code>)
          <div style="color:#475569;font-size:12px;margin-top:2px;">${escapeHtml(u.section)} · ${escapeHtml(u.country)} · ${escapeHtml(u.email)}</div>
        </button>
      </form>`,
    )
    .join('\n');

  const errorBlock = errorMessage
    ? `<p role="alert" style="color:#c81e1e;background:#fef2f2;border:1px solid #fecaca;padding:10px 12px;border-radius:6px;">${escapeHtml(errorMessage)}</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Fake ESN Accounts (${protocol})</title>
</head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;">
  <main style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:24px;">
    <h1 style="margin:0 0 8px 0;font-size:22px;color:#2e3192;">Fake ESN Accounts (${protocol})</h1>
    <p style="margin:0 0 16px 0;color:#475569;font-size:14px;">For development and tests. Choose an account to authenticate.</p>
    ${errorBlock}
    <div style="display:grid;gap:10px;margin-bottom:20px;">
      ${buttons}
    </div>
    <form method="POST" action="${action}" style="border-top:1px solid #e2e8f0;padding-top:16px;display:flex;gap:8px;">
      ${hiddenFields}
      <label for="custom-username" style="position:absolute;width:1px;height:1px;overflow:hidden;">Username</label>
      <input id="custom-username" name="username" type="text" placeholder="Enter username..." required style="flex:1;padding:10px 12px;border:1px solid #64748b;border-radius:6px;" />
      <button type="submit" style="padding:10px 16px;background:#2e3192;color:#ffffff;border:none;border-radius:6px;cursor:pointer;font-weight:600;">Sign in</button>
    </form>
  </main>
</body>
</html>`;
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export const OAUTH_CLIENT_ID = 'practice-client';
export const OAUTH_CLIENT_SECRET = 'practice-secret';
const OAUTH_SCOPE = 'oauth2_access_to_profile_information';
const CODE_TTL_MS = 60_000;

/** A number that stays the same for a username, like the ID in the real ESN Accounts. */
function subjectOf(user) {
  return (
    user.sub ?? String(crypto.createHash('sha256').update(user.username).digest().readUInt32BE())
  );
}

/**
 * The OAuth 2.0 login of ESN Accounts, as ESNscope by ESN Hungary describes it (see NOTICE.md).
 * Like the real one it does not tell the section and country, and it names roles differently.
 */
function buildUserInfo(user) {
  return {
    sub: subjectOf(user),
    preferred_username: user.username,
    name: `${user.first} ${user.last}`,
    given_name: user.first,
    family_name: user.last,
    email: user.email,
    email_verified: user.emailVerified ?? true,
    picture: user.picture,
    groups: user.groups ?? {},
  };
}

function createOAuthHandler(users, userMap) {
  const codes = new Map();
  const accessTokens = new Map();

  const sendJson = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  async function authorize(req, res, url) {
    const isForm = req.method === 'POST';
    const params = isForm ? new URLSearchParams(await readBody(req)) : url.searchParams;
    const username = params.get(isForm ? 'username' : 'user')?.trim();
    const request = Object.fromEntries(
      [
        'response_type',
        'client_id',
        'redirect_uri',
        'scope',
        'state',
        'code_challenge',
        'code_challenge_method',
      ].map((name) => [name, params.get(name) ?? '']),
    );
    const isValid =
      request.response_type === 'code' &&
      request.client_id === OAUTH_CLIENT_ID &&
      request.redirect_uri &&
      request.scope === OAUTH_SCOPE &&
      request.code_challenge &&
      request.code_challenge_method === 'S256';
    if (!isValid) {
      sendJson(res, 400, { error: 'invalid_request' });
      return;
    }

    const user = username && userMap.get(username.toLowerCase());
    if (!user) {
      res.writeHead(username ? 400 : 200, { 'Content-Type': 'text/html; charset=utf-8' });
      const page = { protocol: 'OAuth', action: '/oauth/authorize', form: request };
      res.end(renderLoginHtml(users, page, username ? `Unknown user "${username}"` : ''));
      return;
    }
    const code = crypto.randomBytes(16).toString('hex');
    codes.set(code, { user, request, expiresAt: Date.now() + CODE_TTL_MS });
    const target = new URL(request.redirect_uri);
    target.searchParams.set('code', code);
    target.searchParams.set('state', request.state);
    res.writeHead(302, { Location: target.toString() });
    res.end();
  }

  async function exchangeCode(req, res) {
    const params = new URLSearchParams(await readBody(req));
    if (
      params.get('client_id') !== OAUTH_CLIENT_ID ||
      params.get('client_secret') !== OAUTH_CLIENT_SECRET
    ) {
      sendJson(res, 401, { error: 'invalid_client' });
      return;
    }
    const entry = codes.get(params.get('code'));
    codes.delete(params.get('code'));
    const challenge = crypto
      .createHash('sha256')
      .update(params.get('code_verifier') ?? '')
      .digest('base64url');
    const isValid =
      params.get('grant_type') === 'authorization_code' &&
      entry &&
      Date.now() <= entry.expiresAt &&
      entry.request.redirect_uri === params.get('redirect_uri') &&
      entry.request.code_challenge === challenge;
    if (!isValid) {
      sendJson(res, 400, { error: 'invalid_grant' });
      return;
    }
    const accessToken = crypto.randomBytes(16).toString('hex');
    accessTokens.set(accessToken, entry.user);
    sendJson(res, 200, {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: OAUTH_SCOPE,
    });
  }

  function sendUserInfo(req, res) {
    const user = accessTokens.get(req.headers.authorization?.replace(/^Bearer /, ''));
    if (user) sendJson(res, 200, buildUserInfo(user));
    else sendJson(res, 401, { error: 'invalid_token' });
  }

  /** Answers the request if it is one of the OAuth login, and tells whether it did. */
  return async (req, res, url) => {
    if (url.pathname === '/oauth/authorize') await authorize(req, res, url);
    else if (req.method === 'POST' && url.pathname === '/oauth/token') await exchangeCode(req, res);
    else if (req.method === 'GET' && url.pathname === '/oauth/v2/userinfo') sendUserInfo(req, res);
    else return false;
    return true;
  };
}

/** The only Google Calendar that the tests can link. */
const PRACTICE_CALENDAR = '/calendar/ical/practice%40group.calendar.google.com/public/basic.ics';

/** What Google sends for a calendar: a visit of two whole days, a weekly call and a private event. */
function buildCalendar() {
  const day = (offset) =>
    new Date(Date.now() + offset * 24 * 60 * 60_000).toISOString().slice(0, 10).replaceAll('-', '');
  const event = (uid, ...lines) => [
    'BEGIN:VEVENT',
    `UID:${uid}@google.com`,
    ...lines,
    'END:VEVENT',
  ];
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
    ...event(
      'visit',
      'SUMMARY:Visit to the venue',
      `DTSTART;VALUE=DATE:${day(2)}`,
      `DTEND;VALUE=DATE:${day(4)}`,
      'LOCATION:Congress centre\\, Brussels',
      'DESCRIPTION:Bring the <b>floor plan</b>.',
    ),
    ...event(
      'call',
      'SUMMARY:Call of the organisers',
      `DTSTART:${day(-13)}T180000Z`,
      `DTEND:${day(-13)}T190000Z`,
      'RRULE:FREQ=WEEKLY;COUNT=8',
    ),
    ...event('dentist', 'SUMMARY:Dentist', `DTSTART:${day(2)}T090000Z`, 'CLASS:PRIVATE'),
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function createFakeCasServer(users = DEFAULT_USERS) {
  const userMap = new Map(users.map((u) => [u.username.toLowerCase(), u]));
  const tickets = new Map();
  const TICKET_TTL_MS = 60_000;

  function issueTicket(username, service) {
    const user = userMap.get(username.toLowerCase());
    if (!user) return null;
    const ticket = `ST-${crypto.randomBytes(16).toString('hex')}`;
    tickets.set(ticket, {
      user,
      service,
      expiresAt: Date.now() + TICKET_TTL_MS,
    });
    return ticket;
  }

  function consumeTicket(ticket, service) {
    const entry = tickets.get(ticket);
    if (!entry) {
      return { ok: false, code: 'INVALID_TICKET', message: 'Ticket not recognized' };
    }
    tickets.delete(ticket);
    if (Date.now() > entry.expiresAt) {
      return { ok: false, code: 'INVALID_TICKET', message: 'Ticket expired' };
    }
    if (entry.service !== service) {
      return {
        ok: false,
        code: 'INVALID_SERVICE',
        message: 'Ticket does not match supplied service',
      };
    }
    return { ok: true, user: entry.user };
  }

  const handleOAuth = createOAuthHandler(users, userMap);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = url.pathname;

      if (req.method === 'GET' && pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ status: 'ok' }));
        return;
      }

      if (req.method === 'GET' && pathname === '/users') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ users }));
        return;
      }

      if (req.method === 'GET' && pathname === PRACTICE_CALENDAR) {
        res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8' });
        res.end(buildCalendar());
        return;
      }

      if (await handleOAuth(req, res, url)) return;

      if (req.method === 'GET' && pathname === '/login') {
        const service = url.searchParams.get('service') ?? '';
        const preselectedUser = url.searchParams.get('user');
        if (preselectedUser && service) {
          const ticket = issueTicket(preselectedUser, service);
          if (ticket) {
            res.writeHead(302, { Location: appendTicketToService(service, ticket) });
            res.end();
            return;
          }
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            renderLoginHtml(users, { form: { service } }, `Unknown user "${preselectedUser}"`),
          );
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderLoginHtml(users, { form: { service } }));
        return;
      }

      if (req.method === 'POST' && pathname === '/login') {
        const raw = await readBody(req);
        const params = new URLSearchParams(raw);
        const service = params.get('service') ?? '';
        const username = (params.get('username') ?? '').trim();
        if (!service) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderLoginHtml(users, { form: { service: '' } }, 'Missing service parameter'));
          return;
        }
        const ticket = issueTicket(username, service);
        if (!ticket) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderLoginHtml(users, { form: { service } }, `Unknown user "${username}"`));
          return;
        }
        res.writeHead(302, { Location: appendTicketToService(service, ticket) });
        res.end();
        return;
      }

      if (
        req.method === 'GET' &&
        (pathname === '/serviceValidate' || pathname === '/p3/serviceValidate')
      ) {
        const ticket = url.searchParams.get('ticket') ?? '';
        const service = url.searchParams.get('service') ?? '';
        if (!ticket || !service) {
          res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
          res.end(buildFailureXml('INVALID_REQUEST', 'Missing ticket or service parameter'));
          return;
        }
        const result = consumeTicket(ticket, service);
        res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
        if (!result.ok) {
          res.end(buildFailureXml(result.code, result.message));
          return;
        }
        res.end(buildSuccessXml(result.user));
        return;
      }

      if (req.method === 'GET' && pathname === '/logout') {
        const service = url.searchParams.get('service');
        if (service) {
          res.writeHead(302, { Location: service });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<!DOCTYPE html><html lang="en"><body><main><h1>Logged out</h1></main></body></html>',
        );
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }));
    }
  });

  return { server, issueTicket, users };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const port = Number(process.env.PORT ?? 8080);
  const { server } = createFakeCasServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`fake-cas listening on http://0.0.0.0:${port}`);
  });
}
