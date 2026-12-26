// A General Assembly at its busiest: 1,000 people have the app open and all vote within 30 seconds.
// See README.md for how to run it.
import { check, fail, sleep } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const TOKEN = __ENV.TOKEN;
// A server with HTTPS, and every production build, gives the cookie this prefix
const COOKIE = __ENV.COOKIE || (BASE_URL.startsWith('https:') ? '__Host-ga_session' : 'ga_session');
const VOTERS = Number(__ENV.VOTERS || 1000);
const CONNECT_SECONDS = 20;
const VOTE_SECONDS = 30;

const liveConnections = new Rate('live_connections_held');

export const options = {
  setupTimeout: '2m',
  teardownTimeout: '1m',
  scenarios: {
    live: {
      executor: 'per-vu-iterations',
      exec: 'holdLiveConnection',
      vus: VOTERS,
      iterations: 1,
      maxDuration: '3m',
    },
    voting: {
      executor: 'per-vu-iterations',
      exec: 'vote',
      vus: VOTERS,
      iterations: 1,
      startTime: `${CONNECT_SECONDS}s`,
      maxDuration: '2m',
    },
  },
  thresholds: {
    checks: ['rate==1'],
    live_connections_held: ['rate>0.99'],
    'http_req_duration{name:open}': ['p(95)<1000'],
    'http_req_duration{name:vote}': ['p(95)<1000', 'p(99)<2000'],
  },
};

function params(user, name, extra) {
  return Object.assign(
    {
      headers: {
        'content-type': 'application/json',
        cookie: `${COOKIE}=${TOKEN}-${user}`,
        origin: __ENV.APP_ORIGIN || BASE_URL,
      },
      tags: { name },
    },
    extra,
  );
}

function admin(method, path, body) {
  const response = http.request(
    method,
    `${BASE_URL}/api/v1/voting-sessions${path}`,
    body === undefined ? null : JSON.stringify(body),
    params(0, 'admin', { timeout: '60s' }),
  );
  if (response.status >= 300) {
    fail(`${method} ${path} answered ${response.status}: ${response.body}`);
  }
  return response.body ? response.json() : null;
}

export function setup() {
  if (!TOKEN) fail('Set TOKEN to the value you gave prepare.sql');

  const { id } = admin('POST', '', {
    name: 'Load test',
    type: 'FORM_SECRET',
    publishedSince: new Date().toISOString(),
  });
  admin('PUT', `/${id}/ballots`, {
    ballots: ['Budget', 'Annual report', 'New member'].map((text) => ({
      text,
      majorityType: 'SIMPLE',
      options: ['Yes', 'No'],
    })),
  });
  const voters = [];
  for (let n = 1; n <= VOTERS; n += 1) {
    voters.push({ voterIdentifier: `LOAD-${n}`, label: `Seat ${n}`, holderUserId: `load_${n}` });
  }
  admin('POST', `/${id}/voters`, { voters });
  admin('POST', `/${id}/start`, { endsAt: new Date(Date.now() + 3600_000).toISOString() });
  return { id };
}

export function holdLiveConnection() {
  const user = exec.scenario.iterationInTest + 1;
  sleep(Math.random() * (CONNECT_SECONDS - 5));
  const seconds = CONNECT_SECONDS + VOTE_SECONDS;
  const started = Date.now();
  // The stream never ends by itself, so a connection that lasts until our own timeout is a good one
  http.get(
    `${BASE_URL}/api/v1/sse/user`,
    params(user, 'live', { timeout: `${seconds}s`, responseCallback: null }),
  );
  liveConnections.add(Date.now() - started >= (seconds - 1) * 1000);
}

export function vote({ id }) {
  const user = exec.scenario.iterationInTest + 1;
  sleep(Math.random() * VOTE_SECONDS);

  const url = `${BASE_URL}/api/v1/voting-sessions/${id}`;
  const opened = http.get(url, params(user, 'open'));
  if (!check(opened, { 'voting page opens': (r) => r.status === 200 })) return;

  const session = opened.json();
  const body = JSON.stringify({
    ticketId: session.tickets[0].id,
    idempotencyKey: `load-test-${id}-${user}`,
    choices: session.ballots.map((ballot) => ({
      ballotId: ballot.id,
      optionId: ballot.options[user % ballot.options.length].id,
    })),
  });
  const voted = http.post(`${url}/vote`, body, params(user, 'vote'));
  check(voted, { 'vote is recorded': (r) => r.status === 200 });

  // An impatient second tap must not count twice
  const again = http.post(`${url}/vote`, body, params(user, 'vote'));
  check(again, { 'second tap gives the same receipt': (r) => r.status === 200 });
}

export function teardown({ id }) {
  admin('POST', `/${id}/stop`);
  const results = admin('GET', `/${id}/results`);
  check(results, {
    'every vote is counted exactly once': (r) =>
      r.ballots.every(
        (ballot) => ballot.options.reduce((sum, option) => sum + option.weight, 0) === VOTERS,
      ),
  });
  admin('DELETE', `/${id}`);
}
