// Fills the online demo with a made-up assembly, and the local version if somebody asks for it (see
// docs/try-locally.md). Runs inside the container of the app and uses the ordinary API as the test
// accounts, so the same rules apply as for people.
const APP = 'http://localhost:3000';
const ACCOUNTS = process.env.CAS_URL;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const inFuture = (ms) => new Date(Date.now() + ms).toISOString();
const dateIn = (days) => inFuture(days * DAY).slice(0, 10);

const cookiesOf = (response) => response.headers.getSetCookie().map((value) => value.split(';')[0]);

/** Signs in through the fake ESN Accounts and returns a function that calls the API as this person. */
async function signIn(username) {
  const start = await fetch(`${APP}/api/v1/auth/cas/login`, { redirect: 'manual' });
  const { searchParams } = new URL(start.headers.get('location'), process.env.APP_ORIGIN);
  const service = encodeURIComponent(searchParams.get('service'));
  const login = await fetch(`${ACCOUNTS}/login?user=${username}&service=${service}`, {
    redirect: 'manual',
  });
  const { search } = new URL(login.headers.get('location'));
  const callback = await fetch(`${APP}/api/v1/auth/cas/callback${search}`, {
    redirect: 'manual',
    headers: { Cookie: cookiesOf(start).join('; ') },
  });
  // With HTTPS the name starts with __Host-
  const cookie = cookiesOf(callback).find((value) => /^(__Host-)?ga_session=./.test(value));
  if (!cookie) throw new Error(`${username} could not sign in`);

  return async (method, path, body) => {
    const isForm = body instanceof FormData;
    const response = await fetch(`${APP}/api/v1${path}`, {
      method,
      headers: { Cookie: cookie, ...(!isForm && { 'Content-Type': 'application/json' }) },
      ...(body && { body: isForm ? body : JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return text ? JSON.parse(text) : null;
  };
}

/** A PDF of one page with these lines. */
function makePdf(lines) {
  const text = lines.map((line) => `(${line.replace(/[()\\]/g, '\\$&')}) Tj T*`).join('\n');
  const page = `BT /F1 14 Tf 24 TL 60 760 Td\n${text}\nET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${page.length} >>\nstream\n${page}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  return `${pdf}xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
}

/** Uploads a PDF as this person and returns its id. */
async function upload(person, kind, name, lines) {
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', new File([makePdf(lines)], name, { type: 'application/pdf' }));
  return (await person('POST', '/media/attachments', form)).id;
}

const ada = await signIn('admin');

// Keep what somebody did, for example when a Codespace was stopped and opened again
const { organisations } = await ada('GET', '/national-organisations');
if (organisations.length > 0) {
  console.log('Nothing added: this app already has National Organisations.');
  process.exit();
}

// Everybody has to sign in once before they can get a seat in a vote
const daan = await signIn('dashboard_mgr');
const vera = await signIn('voter_nl');
const nora = await signIn('delegate_nl');
const marco = await signIn('delegate_it');
const rolf = await signIn('restricted_user');
const paula = await signIn('proxy_es');
const others = ['opp_mgr', 'scrutineer', 'rep_nl', 'voter_it', 'rep_it', 'rep_es'];
for (const username of [...others, 'voter_de', 'rep_de', 'voter_fr', 'voter_pl']) {
  await signIn(username);
}

// Sam checks the votes, and cannot change them or have a seat
const { roles } = await ada('GET', '/permission-roles');
const scrutineers = roles.find(({ id }) => id === 'role-scrutineer');
await ada('PUT', `/permission-roles/${scrutineers.id}`, {
  ...scrutineers,
  members: ['scrutineer'],
});

const published = inFuture(-MINUTE);

const later = await ada('POST', '/events', {
  name: 'Autumn General Assembly (demo)',
  startsOn: dateIn(150),
  endsOn: dateIn(152),
  place: 'Amsterdam, Netherlands',
});
const assembly = await ada('POST', '/events', {
  name: 'Spring General Assembly (demo)',
  startsOn: dateIn(0),
  endsOn: dateIn(2),
  place: 'Brussels, Belgium',
});
const finance = await ada('POST', '/categories', { name: 'Finance', color: 'ESNorange' });
const people = await ada('POST', '/categories', { name: 'Candidates', color: 'ESNcyan' });

// --- Votes ---------------------------------------------------------------------------------------

// The first delegate has the vote; the others can speak and propose. Portugal and Estonia sent
// nobody, so Paula of Spain votes three times. More than two proxies is not allowed (Statutes 38.4).
const countries = [
  { code: 'NL', name: 'Netherlands', sectionCount: 16, delegates: ['voter_nl', 'rep_nl'] },
  { code: 'IT', name: 'Italy', sectionCount: 50, delegates: ['voter_it', 'rep_it'] },
  { code: 'DE', name: 'Germany', sectionCount: 40, delegates: ['voter_de', 'rep_de'] },
  { code: 'ES', name: 'Spain', sectionCount: 38, delegates: ['proxy_es', 'rep_es'] },
  { code: 'FR', name: 'France', sectionCount: 35, delegates: ['voter_fr'] },
  { code: 'PL', name: 'Poland', sectionCount: 30, delegates: ['voter_pl'] },
  { code: 'PT', name: 'Portugal', sectionCount: 14, proxyTo: 'ES' },
  { code: 'EE', name: 'Estonia', sectionCount: 3, proxyTo: 'ES' },
];
const organisationIds = {};
for (const { code, name, sectionCount } of countries) {
  const organisation = { code, name, sectionCount, hasVotingRight: true };
  organisationIds[code] = (await ada('POST', '/national-organisations', organisation)).id;
}
for (const { code, delegates = [], proxyTo } of countries) {
  const { id } = await ada('PUT', `/delegations/${assembly.id}/${organisationIds[code]}`, {
    delegateIds: delegates,
    votingDelegateId: delegates[0] ?? null,
    proxyOrganisationId: organisationIds[proxyTo] ?? null,
  });
  // A proxy only counts after its holder accepted it
  if (proxyTo) await paula('POST', `/delegations/${id}/proxy-answer`, { answer: 'ACCEPTED' });
}
const seats = countries.map(({ code, name }) => ({ voterIdentifier: code, label: name }));

// One list of voters for all votes of the assembly
await ada('POST', `/seat-lists/${assembly.id}/seats`, { voters: seats });
// Gives each seat to who was registered above, also the proxies
await ada('POST', `/seat-lists/${assembly.id}/registered-voters`);

async function addVote(vote, ballots) {
  const { id } = await ada('POST', '/voting-sessions', {
    ...vote,
    eventId: assembly.id,
    publishedSince: published,
  });
  if (ballots) await ada('PUT', `/voting-sessions/${id}/ballots`, { ballots });
  return id;
}

const rollCall = await addVote({
  name: 'Roll call',
  description: 'Who is present? The other votes use this to check the quorum.',
  type: 'ROLL_CALL',
});
const { tickets } = await ada('POST', `/voting-sessions/${rollCall}/start`, {});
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
  content: '<p>Ask your question here. You can thank somebody without your name.</p>',
  categoryId: finance.id,
  eventId: assembly.id,
  publishedSince: published,
  mustBeSigned: false,
  appreciations: true,
  subjects: [{ type: 'USER', userId: 'delegate_nl' }],
});
await ada('POST', `/topics/${wall.id}/open`);
const travel = await vera('POST', `/topics/${wall.id}/posts`, {
  kind: 'QUESTION',
  summary: 'Why does the travel budget go up?',
  text: 'It was much lower last year.',
});
await marco('POST', `/topics/${wall.id}/posts/${travel.id}/reactions`);
await rolf('POST', `/topics/${wall.id}/posts/${travel.id}/reactions`);
await marco('POST', `/topics/${wall.id}/posts`, {
  kind: 'QUESTION',
  summary: 'Is there money for new sections?',
});
await rolf('POST', `/topics/${wall.id}/posts`, {
  kind: 'APPRECIATION',
  text: 'Thank you to the treasurer for the clear tables!',
  anonymous: true,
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
const question = await nora('POST', `/topics/${candidate.id}/posts`, {
  kind: 'QUESTION',
  summary: 'How much time do you have for this?',
  text: 'The team meets every month.',
});
await marco('POST', `/topics/${candidate.id}/posts`, {
  kind: 'ANSWER',
  parentId: question.id,
  text: 'About five hours a week, and more around the assembly.',
});
await rolf('POST', `/topics/${candidate.id}/posts`, {
  kind: 'QUESTION',
  summary: 'What would you change first?',
});

// --- Agenda --------------------------------------------------------------------------------------

const items = [
  {
    title: 'Opening and roll call',
    startsAt: inFuture(0),
    minutes: 15,
    votingSessionId: rollCall,
  },
  { title: 'Questions about the budget', minutes: 20, topicId: wall.id },
  { title: 'Vote on the budget', minutes: 10, votingSessionId: budget },
  { title: 'Choose the next host', minutes: 10, votingSessionId: nextHost },
  { title: 'Meetings per region', startsAt: inFuture(DAY), minutes: 90 },
  { title: 'Closing', minutes: 5 },
];
let agenda;
for (const item of items) agenda = await ada('POST', `/agenda/${assembly.id}/items`, item);
await ada('PUT', `/agenda/${assembly.id}`, { isPublished: true });
await ada('PUT', `/agenda/items/${agenda.items[1].id}/context`, {
  previous: '',
  content:
    '<p>The treasurer presents the budget for next year. After that there is time for your questions, and then we vote.</p><ul><li>The travel budget goes from 20,000 to 24,000 euros.</li><li>There is a new line of 1,500 euros for this app.</li></ul><p>Read this first:</p><ul><li><a href="https://example.org/budget">The budget for next year</a></li><li><a href="https://example.org/explanation">Explanation by the treasurer</a></li></ul>',
});
for (const { id } of agenda.items.slice(0, 2)) {
  await ada('PUT', `/agenda/${assembly.id}/current`, { itemId: id });
}

// --- Before the assembly -------------------------------------------------------------------------

// Once this day has passed, the demo keeps the call open with a later one
const callDeadline = new Date('2027-01-13T23:59:00+01:00');
const organisingCall = await ada('POST', '/opportunities', {
  name: 'Organising committee of the General Assembly, autumn 2027',
  content: `
    <p>Dear network,</p>
    <p>It is a pleasure to open the call for the organising committee of the General Assembly in autumn 2027. This is an example: the dates, numbers and links are made up.</p>
    <h2>The basics</h2>
    <ul>
      <li><strong>Dates:</strong> choose one of 7 to 11 October, 14 to 18 October or 21 to 25 October 2027</li>
      <li><strong>Duration:</strong> 5 days</li>
      <li><strong>Participants:</strong> 300 places</li>
    </ul>
    <h2>What we ask from you</h2>
    <ul>
      <li>A venue with one room for everybody and enough beds nearby</li>
      <li>A team of at least eight people</li>
      <li>The full list of requirements is in the <a href="https://example.org/events-policy">Events Policy</a></li>
    </ul>
    <h2>Branding</h2>
    <p>Follow the <a href="https://example.org/visual-identity">Visual Identity Manual</a> in everything you make.</p>
    <h2>Budget and contracts</h2>
    <p>Send a first budget with your application form. We sign the contracts together after the election.</p>
    <h2>Help with your application</h2>
    <p>Write to us, or join the online question hour a week before the deadline.</p>
    <h2>Election</h2>
    <p>Every complete application becomes a Q&amp;A topic, where the network can ask you questions. The General Assembly then votes.</p>`,
  contactEmail: 'board@example.org',
  publishedSince: published,
  willCloseAt: callDeadline > new Date() ? callDeadline.toISOString() : inFuture(21 * DAY),
  attachments: [
    {
      label: 'Template of the application form',
      mediaFileId: await upload(ada, 'PUBLIC_ATTACHMENT', 'application-form-template.pdf', [
        'Application form (example)',
        'City and section:',
        'Dates you prefer:',
        'Venue:',
        'Team:',
        'Budget:',
      ]),
    },
  ],
  expectedAttachments: [
    { name: 'Application form', required: true, isPublic: true, sortOrder: 0 },
    { name: 'Support letter', required: false, isPublic: true, sortOrder: 1 },
    { name: 'Additional documents', required: false, sortOrder: 2 },
  ],
});
const applicationForm = (person, city) =>
  upload(person, 'PRIVATE_ATTACHMENT', 'application-form.pdf', [
    'Application form (example)',
    `City: ${city}`,
    'Dates we prefer: 14 to 18 October 2027',
  ]);
await rolf('POST', `/opportunities/${organisingCall.id}/applications`, {
  motivation:
    'We would love to welcome everybody to Berlin. Our team of ten organised three national events, and we have a venue that fits 400 people.',
  attachments: [
    {
      expectedAttachmentName: 'Application form',
      mediaFileId: await applicationForm(rolf, 'Berlin'),
      isPublic: true,
    },
  ],
});
await marco('POST', `/opportunities/${organisingCall.id}/applications`, {
  motivation:
    'Rome is easy to reach from every country, and our university lends us its main hall for free.',
  attachments: [
    {
      expectedAttachmentName: 'Application form',
      mediaFileId: await applicationForm(marco, 'Rome'),
      isPublic: true,
    },
    {
      expectedAttachmentName: 'Support letter',
      mediaFileId: await upload(marco, 'PRIVATE_ATTACHMENT', 'support-letter.pdf', [
        'Support letter (example)',
        'Our university supports this application.',
      ]),
      isPublic: true,
    },
  ],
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
    '<p>The assembly has started, a vote is open and people are asking questions. Sign out and choose another person to see it from their side: Ada leads the assembly, Vera votes for the Netherlands, Ruben represents it without the vote, and Paula votes for Spain and for two countries that gave a proxy.</p>',
  date: published,
  authorName: 'Ada',
  isPinned: true,
});

await ada('PATCH', '/configurations', {
  appTitle: 'GA app (demo)',
  appSubtitle:
    'Everything here is made up. Sign in and choose who you want to be. No password needed.',
  supportEmail: '',
  legalEntityName: 'A made-up organisation',
});
