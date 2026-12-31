import type { TopicsFixtures } from './topics-fixtures.js';
import { adminOnly, entriesFor, type MatrixEntry, signedIn } from './types.js';

type Expected = MatrixEntry['expected'];

const entry = entriesFor((ctx) => ctx.topics());

/** Everybody who is signed in and not banned. */
const notBanned = (status: number): Expected => ({ ...signedIn(status), banned: [403] });
/** The author (`delegate_nl`) and administrators. */
const authorOrAdmin = (status: number): Expected => ({ ...adminOnly(status), member: [status] });
/** Only the author; the item does not exist for others. */
const authorOnly = (status: number): Expected => ({ ...signedIn(404), member: [status] });
const opportunityManagers = (status: number): Expected => ({
  ...adminOnly(status),
  oppMgr: [status],
});

const topic = (f: TopicsFixtures) => [f.topic.id];
const post = (f: TopicsFixtures) => [f.topic.id, f.question.id];
const double = (f: TopicsFixtures) => [f.topic.id, f.double.id];
const draft = (f: TopicsFixtures) => [f.draft.id];
const opportunity = (f: TopicsFixtures) => [f.opportunity.id];
const rejected = (f: TopicsFixtures) => [f.opportunity.id, f.rejected.id];

const POST = '/topics/:id/posts/:postId';
const APPLICATION = '/opportunities/:id/applications/:applicationId';

export const TOPICS_MATRIX: MatrixEntry[] = [
  entry('GET /topics', signedIn(200)),
  entry('POST /topics', adminOnly(201), undefined, (f) => ({
    type: 'LIVE',
    name: 'New',
    subjects: [{ type: 'SECTION', name: 'ESN Leiden' }],
    ...f.context,
  })),
  entry('POST /topics/from-application', adminOnly(201), undefined, (f) => ({
    applicationId: f.approved.id,
    ...f.context,
    publicFileIds: [],
  })),
  entry('GET /topics/overview', signedIn(200)),
  entry('POST /topics/similar-questions', signedIn(200), undefined, (f) => ({
    topicId: f.topic.id,
    text: 'Why?',
  })),
  entry('GET /topics/:id', signedIn(200), topic),
  entry('PUT /topics/:id', adminOnly(200), topic, () => ({ name: 'Renamed' })),
  entry('DELETE /topics/:id', adminOnly(204), topic),
  entry('POST /topics/:id/open', adminOnly(200), topic),
  entry('POST /topics/:id/close', adminOnly(200), topic),
  entry('POST /topics/:id/archive', adminOnly(200), topic),
  entry('POST /topics/:id/unarchive', adminOnly(200), topic),
  entry('POST /topics/:id/duplicate', adminOnly(201), topic),
  entry('GET /topics/:id/export', adminOnly(200), topic),
  entry('GET /topics/:id/related', signedIn(200), topic),
  entry('POST /topics/:id/related/:otherId', adminOnly(201), (f) => [f.topic.id, f.otherTopic.id]),
  entry('DELETE /topics/:id/related/:otherId', adminOnly(204), (f) => [
    f.topic.id,
    f.otherTopic.id,
  ]),

  entry('GET /topics/:id/posts', signedIn(200), topic),
  entry('POST /topics/:id/posts', notBanned(201), topic, () => ({
    kind: 'QUESTION',
    summary: 'Why?',
  })),
  entry(`PUT ${POST}`, authorOrAdmin(200), post, () => ({ summary: 'Why not?' })),
  entry(`DELETE ${POST}`, authorOrAdmin(204), post),
  entry(`GET ${POST}/reactions`, signedIn(200), post),
  entry(`POST ${POST}/reactions`, notBanned(200), post),
  entry(`DELETE ${POST}/reactions`, notBanned(200), post),
  entry(`POST ${POST}/mark-complete`, authorOrAdmin(200), post),
  entry(`POST ${POST}/undo-complete`, adminOnly(200), post),
  entry(`POST ${POST}/discuss`, adminOnly(200), post),
  entry(`POST ${POST}/stop-discussing`, adminOnly(200), post),
  entry(`POST ${POST}/delete-and-ban`, adminOnly(200), post),
  entry(`POST ${POST}/duplicate`, adminOnly(200), post, (f) => ({ postId: f.original.id })),
  entry(`POST ${POST}/undo-duplicate`, adminOnly(200), double),

  entry('GET /drafts', signedIn(200)),
  entry('POST /drafts', notBanned(201), undefined, (f) => ({
    type: 'QUESTION',
    refId: f.topic.id,
  })),
  entry('GET /drafts/:id', authorOnly(200), draft),
  entry('PUT /drafts/:id', { ...authorOnly(200), banned: [403] }, draft, () => ({ text: 'More' })),
  entry('DELETE /drafts/:id', authorOnly(204), draft),

  entry('GET /opportunities', signedIn(200)),
  entry('POST /opportunities', opportunityManagers(201), undefined, () => ({ name: 'New call' })),
  entry('GET /opportunities/:id', signedIn(200), opportunity),
  entry('PUT /opportunities/:id', opportunityManagers(200), opportunity, () => ({ name: 'Call' })),
  entry('DELETE /opportunities/:id', opportunityManagers(204), opportunity),
  entry('POST /opportunities/:id/open', opportunityManagers(200), opportunity),
  entry('POST /opportunities/:id/close', opportunityManagers(200), opportunity),
  entry('POST /opportunities/:id/archive', opportunityManagers(200), opportunity),
  entry('POST /opportunities/:id/unarchive', opportunityManagers(200), opportunity),
  entry('POST /opportunities/:id/duplicate', opportunityManagers(201), opportunity),
  entry('GET /opportunities/:id/applications', signedIn(200), opportunity),
  entry('GET /opportunities/:id/applications/export', opportunityManagers(200), opportunity),
  entry(
    'POST /opportunities/:id/applications',
    notBanned(201),
    (f) => [f.emptyOpportunity.id],
    () => ({ motivation: 'Me' }),
  ),
  // Managers may not change somebody else's application, and others cannot see that it exists
  entry(
    `PUT ${APPLICATION}`,
    { anon: [401], member: [200], banned: [403], dashMgr: [404], oppMgr: [403], admin: [403] },
    rejected,
    () => ({ motivation: 'Again' }),
  ),
  entry(
    `DELETE ${APPLICATION}`,
    { anon: [401], member: [204], banned: [403], dashMgr: [404], oppMgr: [403], admin: [403] },
    rejected,
  ),
  entry(`POST ${APPLICATION}/approve`, opportunityManagers(200), rejected, () => ({})),
  entry(`POST ${APPLICATION}/reject`, opportunityManagers(200), rejected, () => ({})),
];
