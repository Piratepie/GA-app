import type { TopicsFixtures } from './topics-fixtures.js';
import { adminOnly, jsonRequest, type MatrixEntry, signedIn } from './types.js';

type Expected = MatrixEntry['expected'];

const API = '/api/v1';

/** `route` holds the registered path; `ids` fills its parameters from the fixtures, in order. */
function entry(
  route: string,
  expected: Expected,
  ids: (fixtures: TopicsFixtures) => string[] = () => [],
  body?: (fixtures: TopicsFixtures) => unknown,
): MatrixEntry {
  const [method = '', path = ''] = route.split(' ');
  return {
    routeKey: `${method} ${API}${path}`,
    expected,
    buildRequest: async (ctx) => {
      const fixtures = await ctx.topics();
      const values = ids(fixtures);
      const url = `${API}${path.replace(/:\w+/g, () => values.shift() ?? 'missing')}`;
      return body ? jsonRequest(method, url, body(fixtures)) : { method, path: url };
    },
  };
}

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
const question = (f: TopicsFixtures) => [f.topic.id, f.question.id];
const answered = (f: TopicsFixtures) => [f.topic.id, f.answered.id];
const answer = (f: TopicsFixtures) => [f.topic.id, f.answered.id, f.answer.id];
const live = (f: TopicsFixtures) => [f.live.id];
const message = (f: TopicsFixtures) => [f.live.id, f.message.id];
const draft = (f: TopicsFixtures) => [f.draft.id];
const opportunity = (f: TopicsFixtures) => [f.opportunity.id];
const rejected = (f: TopicsFixtures) => [f.opportunity.id, f.rejected.id];

const QUESTION = '/topics/:id/questions/:questionId';
const ANSWER = `${QUESTION}/answers/:answerId`;
const MESSAGE = '/topics/:id/messages/:messageId';
const APPLICATION = '/opportunities/:id/applications/:applicationId';

export const TOPICS_MATRIX: MatrixEntry[] = [
  entry('GET /topics', signedIn(200)),
  entry('POST /topics', adminOnly(201), undefined, (f) => ({
    type: 'LIVE',
    name: 'New',
    ...f.context,
  })),
  entry('POST /topics/from-application', adminOnly(201), undefined, (f) => ({
    applicationId: f.approved.id,
    ...f.context,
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

  entry('GET /topics/:id/questions', signedIn(200), topic),
  entry('POST /topics/:id/questions', notBanned(201), topic, () => ({ summary: 'Why?' })),
  entry(`GET ${QUESTION}`, signedIn(200), question),
  entry(`PUT ${QUESTION}`, authorOrAdmin(200), question, () => ({ summary: 'Why not?' })),
  entry(`DELETE ${QUESTION}`, authorOrAdmin(204), question),
  entry(`GET ${QUESTION}/upvotes`, signedIn(200), question),
  entry(`POST ${QUESTION}/upvotes`, notBanned(201), question),
  entry(`DELETE ${QUESTION}/upvotes`, notBanned(204), question),
  // The topic is about delegate_it, so only administrators can answer here
  entry(`POST ${QUESTION}/answers`, adminOnly(201), answered, () => ({ text: 'Because' })),
  entry(`PUT ${ANSWER}`, adminOnly(200), answer, () => ({ text: 'Edited' })),
  entry(`DELETE ${ANSWER}`, adminOnly(204), answer),
  entry(`GET ${ANSWER}/claps`, signedIn(200), answer),
  entry(`POST ${ANSWER}/claps`, notBanned(201), answer),
  entry(`DELETE ${ANSWER}/claps`, notBanned(204), answer),

  entry('GET /topics/:id/messages', signedIn(200), live),
  entry('POST /topics/:id/messages', notBanned(201), live, () => ({
    type: 'QUESTION',
    summary: 'Hi',
  })),
  entry(`DELETE ${MESSAGE}`, authorOrAdmin(204), message),
  entry(`POST ${MESSAGE}/mark-complete`, authorOrAdmin(200), message),
  entry(`POST ${MESSAGE}/undo-complete`, adminOnly(200), message),
  entry(`POST ${MESSAGE}/delete-and-ban`, adminOnly(200), message),
  entry(`GET ${MESSAGE}/upvotes`, signedIn(200), message),
  entry(`POST ${MESSAGE}/upvotes`, notBanned(201), message),
  entry(`DELETE ${MESSAGE}/upvotes`, notBanned(204), message),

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
