// Fills the online demo with a made-up assembly. Runs inside the container of the app and uses the
// ordinary API as the test accounts, so the same rules apply as for people.
const APP = 'http://localhost:3000';
const ACCOUNTS = 'http://fake-accounts:8080';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const inFuture = (ms) => new Date(Date.now() + ms).toISOString();
const dateIn = (days) => inFuture(days * DAY).slice(0, 10);

/** Signs in through the fake ESN Accounts and returns a function that calls the API as this person. */
async function signIn(username) {
  const service = `${process.env.APP_ORIGIN}/api/v1/auth/cas/callback`;
  const login = await fetch(
    `${ACCOUNTS}/login?user=${username}&service=${encodeURIComponent(service)}`,
    { redirect: 'manual' },
  );
  const { search } = new URL(login.headers.get('location'));
  const callback = await fetch(`${APP}/api/v1/auth/cas/callback${search}`, { redirect: 'manual' });
  const cookie = callback.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .find((value) => value.startsWith('ga_session='));
  if (!cookie) throw new Error(`${username} could not sign in`);

  return async (method, path, body) => {
    const response = await fetch(`${APP}/api/v1${path}`, {
      method,
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return text ? JSON.parse(text) : null;
  };
}

const ada = await signIn('admin');

// The Codespace was stopped and opened again: keep what the visitor did
const { events } = await ada('GET', '/events');
if (events.length > 0) process.exit();

// Everybody has to sign in once before they can get a seat in a vote
const daan = await signIn('dashboard_mgr');
const vera = await signIn('voter_nl');
await signIn('rep_nl');
await signIn('voter_it');
const nora = await signIn('delegate_nl');
const marco = await signIn('delegate_it');
const rolf = await signIn('restricted_user');
await signIn('opp_mgr');
await signIn('scrutineer');

const published = inFuture(-MINUTE);

const later = await ada('POST', '/events', {
  name: 'Autumn General Assembly (demo)',
  startsOn: dateIn(150),
});
const assembly = await ada('POST', '/events', {
  name: 'Spring General Assembly (demo)',
  startsOn: dateIn(0),
});
const finance = await ada('POST', '/categories', { name: 'Finance', color: 'ESNorange' });
const people = await ada('POST', '/categories', { name: 'Candidates', color: 'ESNcyan' });

// --- Votes ---------------------------------------------------------------------------------------

const countries = [
  { code: 'NL', name: 'Netherlands', sectionCount: 16, delegates: ['voter_nl', 'rep_nl'] },
  { code: 'IT', name: 'Italy', sectionCount: 50, delegates: ['voter_it'] },
  { code: 'DE', name: 'Germany', sectionCount: 40, delegates: ['restricted_user'] },
];
for (const { delegates, ...country } of countries) {
  const { id } = await ada('POST', '/national-organisations', { ...country, hasVotingRight: true });
  // The first of them has the vote; the others can speak and propose
  await ada('PUT', `/delegations/${assembly.id}/${id}`, {
    delegateIds: delegates,
    votingDelegateId: delegates[0],
  });
}
const seats = countries.map(({ code, name, delegates }) => ({
  voterIdentifier: code,
  label: name,
  holderUserId: delegates[0],
}));

async function addVote(vote, ballots) {
  const { id } = await ada('POST', '/voting-sessions', {
    ...vote,
    eventId: assembly.id,
    publishedSince: published,
    scrutineers: ['scrutineer'],
  });
  if (ballots) await ada('PUT', `/voting-sessions/${id}/ballots`, { ballots });
  await ada('POST', `/voting-sessions/${id}/voters`, { voters: seats });
  return id;
}

const rollCall = await addVote({
  name: 'Roll call',
  description: 'Who is present? The other votes use this to check the quorum.',
  type: 'ROLL_CALL',
});
const { tickets } = await ada('GET', `/voting-sessions/${rollCall}/voters`);
for (const ticket of tickets) {
  await ada('PUT', `/voting-sessions/${rollCall}/tickets/${ticket.id}/presence`, { present: true });
}

const budget = await addVote(
  {
    name: 'Budget for next year',
    description: 'A secret vote that is open now. Nobody can see who chose what.',
    type: 'FORM_SECRET',
  },
  [
    {
      text: 'Do you approve the budget?',
      majorityType: 'SIMPLE',
      options: ['Approve', 'Reject'],
    },
  ],
);
await ada('POST', `/voting-sessions/${budget}/start`, { endsAt: inFuture(30 * DAY) });

const nextHost = await addVote(
  {
    name: 'Where do we meet next?',
    description: 'A public vote that has not started yet. Ada can start it.',
    type: 'FORM_PUBLIC',
  },
  [
    {
      text: 'Which country hosts the next assembly?',
      majorityType: 'RELATIVE',
      options: ['Atlantis', 'Camelot', 'Moonbase'],
    },
  ],
);

// --- Questions -----------------------------------------------------------------------------------

const wall = await ada('POST', '/topics', {
  type: 'LIVE',
  name: 'Questions about the budget',
  content: '<p>Ask your question here, with or without your name.</p>',
  categoryId: finance.id,
  eventId: assembly.id,
  publishedSince: published,
  mustBeSigned: false,
  appreciations: true,
});
await ada('POST', `/topics/${wall.id}/open`);
const travel = await vera('POST', `/topics/${wall.id}/messages`, {
  type: 'QUESTION',
  summary: 'Why does the travel budget go up?',
  text: 'It was much lower last year.',
});
await marco('POST', `/topics/${wall.id}/messages/${travel.id}/upvotes`);
await rolf('POST', `/topics/${wall.id}/messages/${travel.id}/upvotes`);
await marco('POST', `/topics/${wall.id}/messages`, {
  type: 'QUESTION',
  summary: 'Is there money for new sections?',
  anonymous: true,
});
await rolf('POST', `/topics/${wall.id}/messages`, {
  type: 'APPRECIATION',
  text: 'Thank you to the treasurer for the clear tables!',
});

const candidate = await ada('POST', '/topics', {
  type: 'STANDARD',
  name: 'Candidate for the audit team: Marco',
  content: '<p>Marco applied for the audit team. Ask your questions before the assembly.</p>',
  categoryId: people.id,
  eventId: assembly.id,
  publishedSince: published,
  subjects: [{ type: 'USER', userId: 'delegate_it' }],
});
const question = await nora('POST', `/topics/${candidate.id}/questions`, {
  summary: 'How much time do you have for this?',
  text: 'The team meets every month.',
});
await marco('POST', `/topics/${candidate.id}/questions/${question.id}/answers`, {
  text: 'About five hours a week, and more around the assembly.',
});
await rolf('POST', `/topics/${candidate.id}/questions`, {
  summary: 'What would you change first?',
});

// --- Agenda --------------------------------------------------------------------------------------

const items = [
  { title: 'Opening and roll call', minutes: 15, votingSessionId: rollCall },
  { title: 'Questions about the budget', minutes: 20, topicId: wall.id },
  { title: 'Vote on the budget', minutes: 10, votingSessionId: budget },
  { title: 'Choose the next host', minutes: 10, votingSessionId: nextHost },
  { title: 'Closing', minutes: 5 },
];
let agenda;
for (const item of items) agenda = await ada('POST', `/agenda/${assembly.id}/items`, item);
await ada('PUT', `/agenda/${assembly.id}`, {
  isPublished: true,
  isListOpen: true,
  speakingSeconds: 120,
});
await ada('PUT', `/agenda/items/${agenda.items[1].id}/context`, {
  previous: '',
  content:
    '<p>The treasurer presents the budget for next year. After that there is time for your questions, and then we vote.</p><ul><li>The travel budget goes from 20,000 to 24,000 euros.</li><li>There is a new line of 1,500 euros for this app.</li></ul><p>Read this first:</p><ul><li><a href="https://example.org/budget">The budget for next year</a></li><li><a href="https://example.org/explanation">Explanation by the treasurer</a></li></ul>',
});
for (const { id } of agenda.items.slice(0, 2)) {
  await ada('PUT', `/agenda/${assembly.id}/current`, { itemId: id });
}
await rolf('POST', `/agenda/${assembly.id}/speakers`, {
  kind: 'QUESTION',
  title: 'Travel costs in the budget',
  context: 'Trains became more expensive this year. Is the amount for travel still enough?',
});

// --- Before the assembly -------------------------------------------------------------------------

const opportunity = await ada('POST', '/opportunities', {
  name: 'Join the organising team',
  content: '<p>Help to organise the next assembly. No experience needed.</p>',
  publishedSince: published,
  willCloseAt: inFuture(30 * DAY),
});
await rolf('POST', `/opportunities/${opportunity.id}/applications`, {
  motivation: 'I organised three weekends for my section and would love to do this too.',
});

await daan('POST', '/proposals', {
  eventId: later.id,
  title: 'Longer breaks',
  rationale: 'Nobody can finish a coffee in ten minutes.',
  currentText: 'A break takes at least ten minutes.',
  proposedText: 'A break takes at least twenty minutes.',
});

await ada('POST', '/communications', {
  name: 'Welcome to the demo',
  brief: 'Everything here is made up. Click on anything you like: you cannot break something real.',
  content:
    '<p>The assembly has started, a vote is open and people are asking questions. Sign out and choose another person to see it from their side: Ada leads the assembly, Vera votes for the Netherlands, and Ruben represents it without the vote.</p>',
  date: published,
  authorName: 'Ada',
  isPinned: true,
});

const settings = await ada('GET', '/configurations');
await ada('PUT', '/configurations', {
  ...settings,
  appTitle: 'Assembly app (demo)',
  appSubtitle:
    'Everything here is made up. Sign in and choose who you want to be. No password needed.',
  supportEmail: '',
  legalEntityName: 'A made-up organisation',
});
