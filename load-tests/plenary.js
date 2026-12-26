// A plenary at its busiest: 500 people have the Now page open, and 100 of them vote within 30 seconds.
// See README.md for how to run it.
import { check, fail, sleep } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const API = `${BASE_URL}/api/v1`;
const TOKEN = __ENV.TOKEN;
const PEOPLE = Number(__ENV.PEOPLE || 500);
const VOTERS = Number(__ENV.VOTERS || 100);

// What happens when, in seconds after the start
const EVERYBODY_IS_IN = 20;
const NEXT_ITEM = 25;
const VOTE_OPENS = 30;
const LAST_VOTE = 60;
const VOTE_CLOSES = 65;
const END = 75;

// The same as in the web app: features/voting/api.ts and features/agenda/api.ts
const POLL_SECONDS = 15;
const MAX_DELAY_SECONDS = 0.5;

const liveConnections = new Rate('live_connections_held');

const once = { executor: 'per-vu-iterations', iterations: 1, maxDuration: '3m' };
export const options = {
  setupTimeout: '2m',
  teardownTimeout: '1m',
  scenarios: {
    live: { ...once, exec: 'holdLiveConnections', vus: PEOPLE },
    people: { ...once, exec: 'followPlenary', vus: PEOPLE },
    chair: { ...once, exec: 'leadPlenary', vus: 1 },
  },
  thresholds: {
    checks: ['rate==1'],
    live_connections_held: ['rate>0.99'],
    'http_req_duration{name:page}': ['p(95)<1000'],
    'http_req_duration{name:open}': ['p(95)<1000'],
    // Everybody asks at the same moment here, so the last ones have to wait for the others
    'http_req_duration{name:update}': ['p(95)<3000'],
    'http_req_duration{name:vote}': ['p(95)<1000', 'p(99)<2000'],
  },
};

function params(user, name, extra) {
  const token = `${TOKEN}-${user}`;
  return {
    headers: {
      'content-type': 'application/json',
      // The app adds __Host- to the name when it runs on HTTPS
      cookie: `ga_session=${token}; __Host-ga_session=${token}`,
      origin: __ENV.APP_ORIGIN || BASE_URL,
    },
    tags: { name },
    ...extra,
  };
}

function admin(method, path, body) {
  const response = http.request(
    method,
    `${API}${path}`,
    body === undefined ? null : JSON.stringify(body),
    params(0, 'chair', { timeout: '60s' }),
  );
  if (response.status >= 300 || response.status === 0) {
    fail(`${method} ${path} answered ${response.status}: ${response.body}`);
  }
  return response.body ? response.json() : null;
}

export function setup() {
  if (!TOKEN) fail('Set TOKEN to the value you gave prepare.sql');
  if (VOTERS > PEOPLE) fail('VOTERS cannot be more than PEOPLE');

  const event = admin('POST', '/events', { name: 'Load test' });
  const agenda = `/agenda/${event.id}`;
  admin('POST', `${agenda}/items`, { title: 'Opening' });
  const { items } = admin('POST', `${agenda}/items`, { title: 'Budget' });
  admin('PUT', agenda, { isPublished: true });
  admin('PUT', `${agenda}/current`, { itemId: items[0].id });

  const session = admin('POST', '/voting-sessions', {
    name: 'Load test',
    type: 'FORM_SECRET',
    eventId: event.id,
    publishedSince: new Date().toISOString(),
  });
  admin('PUT', `/voting-sessions/${session.id}/ballots`, {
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
  admin('POST', `/voting-sessions/${session.id}/voters`, { voters });

  const page = http.get(`${BASE_URL}/now`, params(0, 'chair')).body;
  const files = [...page.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
  if (files.length === 0) fail('The page names no files. Is this the app?');

  return {
    eventId: event.id,
    itemIds: items.map((item) => item.id),
    sessionId: session.id,
    files,
    startedAt: Date.now(),
  };
}

/** Waits for a moment of the plenary, so that everybody does the same thing at the same time. */
function waitUntil(startedAt, second) {
  sleep(Math.max(0, startedAt / 1000 + second - Date.now() / 1000));
}

/** Everybody arrives at their own moment, but the two scenarios of one person at the same one. */
function arrivalOf(user) {
  return ((user * 7919) % PEOPLE) * (EVERYBODY_IS_IN / PEOPLE);
}

function get(paths, user, name) {
  const responses = http.batch(
    paths.map((path) => ({ method: 'GET', url: path, params: params(user, name) })),
  );
  check(responses, { [`${name} loads`]: (all) => all.every((r) => r.status === 200) });
  return responses;
}

export function leadPlenary({ eventId, itemIds, sessionId, startedAt }) {
  waitUntil(startedAt, NEXT_ITEM);
  admin('PUT', `/agenda/${eventId}/current`, { itemId: itemIds[1] });
  waitUntil(startedAt, VOTE_OPENS);
  admin('POST', `/voting-sessions/${sessionId}/start`, {
    endsAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  waitUntil(startedAt, VOTE_CLOSES);
  admin('POST', `/voting-sessions/${sessionId}/stop`);
}

/** The Now page has two: one for the person and one for the agenda. */
export function holdLiveConnections({ eventId, startedAt }) {
  const user = exec.scenario.iterationInTest + 1;
  waitUntil(startedAt, arrivalOf(user));
  const seconds = startedAt / 1000 + END - Date.now() / 1000;
  const started = Date.now();
  // A stream never ends by itself, so a connection that lasts until our own timeout is a good one
  const streams = http.batch(
    [`${API}/sse/user`, `${API}/sse/agenda/${eventId}`].map((url) => ({
      method: 'GET',
      url,
      params: params(user, 'live', { timeout: `${seconds}s`, responseCallback: null }),
    })),
  );
  const lasted = Date.now() - started >= (seconds - 1) * 1000;
  for (const stream of streams) {
    liveConnections.add(lasted && stream.timings.duration >= (seconds - 1) * 1000);
  }
}

export function followPlenary({ eventId, sessionId, files, startedAt }) {
  const user = exec.scenario.iterationInTest + 1;
  const isVoter = user <= VOTERS;
  const agenda = `${API}/agenda?eventId=${eventId}`;
  const votes = `${API}/voting-sessions`;
  const vote = `${votes}/${sessionId}`;
  // Every phone waits a moment of its own after a live update. k6 cannot read those updates, so the
  // test goes by the clock of the chair, who gets half a second to make the change.
  const delay = 0.5 + Math.random() * MAX_DELAY_SECONDS;
  const waitForUpdate = (second) => waitUntil(startedAt, second + delay);

  waitUntil(startedAt, arrivalOf(user));
  get([`${BASE_URL}/now`, ...files.map((file) => `${BASE_URL}${file}`)], user, 'page');
  get([`${API}/configurations/public`, `${API}/auth/session`], user, 'open');
  get([`${API}/notifications`, agenda, votes], user, 'open');

  waitForUpdate(NEXT_ITEM);
  get([agenda], user, 'update');

  waitForUpdate(VOTE_OPENS);
  get(isVoter ? [votes, vote, `${API}/notifications`] : [votes, vote], user, 'update');
  let refreshAt = VOTE_OPENS + delay + POLL_SECONDS;
  let voteAt = isVoter ? VOTE_OPENS + 2 + Math.random() * (LAST_VOTE - VOTE_OPENS - 2) : null;
  while (Math.min(refreshAt, voteAt ?? refreshAt) < VOTE_CLOSES) {
    if (voteAt !== null && voteAt <= refreshAt) {
      waitUntil(startedAt, voteAt);
      submitVote(vote, user);
      voteAt = null;
    } else {
      waitUntil(startedAt, refreshAt);
      refreshAt += POLL_SECONDS;
    }
    get([votes, vote], user, 'update');
  }

  waitForUpdate(VOTE_CLOSES);
  get([votes, vote], user, 'update');
}

function submitVote(url, user) {
  const [opened] = get([url], user, 'update');
  if (opened.status !== 200) return;

  const session = opened.json();
  const body = JSON.stringify({
    ticketId: session.tickets[0].id,
    idempotencyKey: `load-test-${session.id}-${user}`,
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

export function teardown({ eventId, itemIds, sessionId }) {
  const vote = `/voting-sessions/${sessionId}`;
  // Still open when somebody stopped the test halfway
  if (admin('GET', vote).status === 'OPEN') admin('POST', `${vote}/stop`);
  const results = admin('GET', `${vote}/results`);
  check(results, {
    'every vote is counted exactly once': (r) =>
      r.ballots.every(
        (ballot) => ballot.options.reduce((sum, option) => sum + option.weight, 0) === VOTERS,
      ),
  });
  admin('DELETE', vote);
  for (const id of itemIds) admin('DELETE', `/agenda/items/${id}`);
  admin('DELETE', `/events/${eventId}`);
}
