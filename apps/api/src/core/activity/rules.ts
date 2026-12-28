import type { ActivityAction } from '@ga-app/shared';
import type { CurrentUser } from '../permissions/effective.js';
import * as load from './snapshots.js';

export interface SkipContext {
  user: CurrentUser;
  before: load.Snapshot | null;
  after: load.Snapshot | null;
  /** The answer of the route, when `readsAnswer` is set */
  answer: Record<string, unknown>;
}

export interface ActivityRule {
  action: ActivityAction;
  /** Looks up the name and the fields, before and after, to show what changed */
  load?: load.Loader;
  /** The parameter in the address that holds the id, `answer` for something new, or empty for a whole list */
  idFrom: string;
  readsAnswer: boolean;
  /** Somebody only looked. Written down once an hour, because screens refresh by themselves. */
  isView: boolean;
  /** A copy that leaves the app, so every single one is written down */
  isExport: boolean;
  skip?: (context: SkipContext) => boolean;
  /** People in the address that are not in the snapshot */
  person?: string;
}

type Options = Partial<Omit<ActivityRule, 'action' | 'load'>>;

const on = (action: ActivityAction, loader?: load.Loader, options: Options = {}): ActivityRule => ({
  action,
  ...(loader ? { load: loader } : {}),
  idFrom: 'id',
  readsAnswer: options.idFrom === 'answer',
  isView: false,
  isExport: false,
  ...options,
});
const created = (action: ActivityAction, loader: load.Loader, options: Options = {}) =>
  on(action, loader, { idFrom: 'answer', readsAnswer: true, ...options });
const viewed = (action: ActivityAction, loader: load.Loader, options: Options = {}) =>
  on(action, loader, { isView: true, ...options });

const exported = (action: ActivityAction, loader?: load.Loader, options: Options = {}) =>
  on(action, loader, { isView: true, isExport: true, ...options });

/** Finishing or deleting a message without being a moderator means that it is your own. */
const revealsAuthor = ({ user, before }: SkipContext) =>
  before?.isAnonymous === true && !user.permissions.has('topics.moderate');

/** Members see only their own applications in the same place. */
const ownApplicationsOnly = ({ user, before }: SkipContext) =>
  !user.permissions.has('opportunities.manage') && !before?.mayMention?.includes(user.id);

const SESSION = '/voting-sessions/:id';
const QUESTION = '/topics/:id/questions/:questionId';
const MESSAGE = '/topics/:id/messages/:messageId';
const question = { idFrom: 'questionId' };
const answer = { idFrom: 'answerId' };
const message = { idFrom: 'messageId' };
const application = { idFrom: 'applicationId' };
const seat = { idFrom: 'ticketId' };
const agenda = { idFrom: 'eventId' };

/**
 * What the log says about each route. A route that changes something has to be here or in
 * NOT_LOGGED; a test checks that. Reading is only here when it opens something confidential.
 */
export const ACTIVITY_RULES: Record<string, ActivityRule> = {
  'PATCH /configurations': on('settings.changed', load.settings),
  'PUT /configurations/email-templates/:key/:locale': on('emails.changed', undefined, {
    idFrom: 'key',
  }),
  'POST /configurations/email-templates/:key/:locale/reset': on('emails.reset', undefined, {
    idFrom: 'key',
  }),
  'POST /configurations/email-templates/:key/:locale/test': on('emails.tested', undefined, {
    idFrom: 'key',
  }),
  'POST /statistics/cleanup': on('settings.cleanedUp'),
  'POST /configurations/postpone-deletion': on('settings.deletionPostponed', load.settings),
  // Without the id: the point is that nothing about this person is left.
  'DELETE /users/:id': on('access.memberRemoved', undefined, { idFrom: '' }),
  'POST /permission-roles': created('roles.created', load.role),
  'PUT /permission-roles/:id': on('roles.changed', load.role),
  'DELETE /permission-roles/:id': on('roles.deleted', load.role),

  'POST /categories': created('categories.created', load.category),
  'PUT /categories/:id': on('categories.changed', load.category),
  'POST /categories/:id/archive': on('categories.archived', load.category),
  'POST /categories/:id/unarchive': on('categories.unarchived', load.category),
  'DELETE /categories/:id': on('categories.deleted', load.category),
  'POST /events': created('events.created', load.event),
  'PUT /events/:id': on('events.changed', load.event),
  'POST /events/:id/archive': on('events.archived', load.event),
  'POST /events/:id/unarchive': on('events.unarchived', load.event),
  'DELETE /events/:id': on('events.deleted', load.event),

  'POST /badges': created('badges.created', load.badge),
  'PUT /badges/:id': on('badges.changed', load.badge),
  'DELETE /badges/:id': on('badges.deleted', load.badge),
  'POST /users/:id/badges/:badgeId': on('badges.given', load.badge, {
    idFrom: 'badgeId',
    person: 'id',
  }),
  'DELETE /users/:id/badges/:badgeId': on('badges.takenBack', load.badge, {
    idFrom: 'badgeId',
    person: 'id',
  }),

  'POST /communications': created('dashboard.newsCreated', load.communication),
  'PUT /communications/:id': on('dashboard.newsChanged', load.communication),
  'POST /communications/:id/archive': on('dashboard.newsArchived', load.communication),
  'POST /communications/:id/unarchive': on('dashboard.newsUnarchived', load.communication),
  'DELETE /communications/:id': on('dashboard.newsDeleted', load.communication),
  'POST /useful-links': created('dashboard.linkCreated', load.usefulLink),
  'PUT /useful-links/:id': on('dashboard.linkChanged', load.usefulLink),
  'POST /useful-links/:id/swap-sort': on('dashboard.linkMoved', load.usefulLink),
  'DELETE /useful-links/:id': on('dashboard.linkDeleted', load.usefulLink),

  'PUT /agenda/:eventId': on('agenda.changed', load.agenda, agenda),
  'POST /agenda/:eventId/publications': on('agenda.published', load.agenda, agenda),
  'POST /agenda/:eventId/items': on('agenda.itemAdded', load.agenda, agenda),
  'PUT /agenda/items/:id': on('agenda.itemChanged', load.agendaItem),
  'PUT /agenda/items/:id/context': on('agenda.itemChanged', load.agendaItem),
  'DELETE /agenda/items/:id': on('agenda.itemDeleted', load.agendaItem),
  'PUT /agenda/:eventId/order': on('agenda.reordered', load.agenda, agenda),
  'PUT /agenda/:eventId/current': on('agenda.currentChanged', load.agenda, agenda),
  'POST /agenda/:eventId/speakers': on('agenda.floorRequested', load.agenda, agenda),
  'POST /agenda/:eventId/speakers/finish': on('agenda.floorFinished', load.agenda, agenda),
  'POST /agenda/:eventId/speakers/:id/call': on('agenda.floorGiven', load.speaker),
  'DELETE /agenda/:eventId/speakers/:id': on('agenda.floorRemoved', load.speaker),
  'POST /agenda/:eventId/speakers/:id/covered': on('agenda.questionCovered', load.speaker),
  'POST /agenda/:eventId/speakers/:id/reject': on('agenda.questionRejected', load.speaker),

  'POST /proposals': created('proposals.submitted', load.proposal),
  'PUT /proposals/:id': on('proposals.changed', load.proposal),
  'POST /proposals/:id/withdraw': on('proposals.withdrawn', load.proposal),
  'POST /proposals/:id/review': on('proposals.reviewed', load.proposal),
  'PUT /proposals/:id/decision': on('proposals.decided', load.proposal),
  'DELETE /proposals/:id': on('proposals.deleted', load.proposal),

  'POST /topics': created('topics.created', load.topic),
  'POST /topics/from-application': created('topics.createdFromApplication', load.topic),
  'PUT /topics/:id': on('topics.changed', load.topic),
  'DELETE /topics/:id': on('topics.deleted', load.topic),
  'POST /topics/:id/open': on('topics.opened', load.topic),
  'POST /topics/:id/close': on('topics.closed', load.topic),
  'POST /topics/:id/archive': on('topics.archived', load.topic),
  'POST /topics/:id/unarchive': on('topics.unarchived', load.topic),
  'POST /topics/:id/duplicate': created('topics.copied', load.topic),
  'GET /topics/:id/export': exported('topics.exported', load.topic),
  'POST /topics/:id/related/:otherId': on('topics.related', load.topic),
  'DELETE /topics/:id/related/:otherId': on('topics.unrelated', load.topic),
  'POST /topics/:id/questions': created('topics.questionAsked', load.question),
  [`PUT ${QUESTION}`]: on('topics.questionChanged', load.question, question),
  [`DELETE ${QUESTION}`]: on('topics.questionDeleted', load.question, question),
  [`POST ${QUESTION}/answers`]: created('topics.answered', load.answer),
  [`PUT ${QUESTION}/answers/:answerId`]: on('topics.answerChanged', load.answer, answer),
  [`DELETE ${QUESTION}/answers/:answerId`]: on('topics.answerDeleted', load.answer, answer),
  'POST /topics/:id/messages': created('topics.messagePosted', load.message, {
    // Unless it is certain that it was signed
    skip: ({ after }) => after?.isAnonymous !== false,
  }),
  [`POST ${MESSAGE}/mark-complete`]: on('topics.messageDone', load.message, {
    ...message,
    skip: revealsAuthor,
  }),
  [`POST ${MESSAGE}/undo-complete`]: on('topics.messageReopened', load.message, message),
  [`DELETE ${MESSAGE}`]: on('topics.messageDeleted', load.message, {
    ...message,
    skip: revealsAuthor,
  }),
  [`POST ${MESSAGE}/delete-and-ban`]: on('topics.messageDeletedAndBanned', load.message, message),

  'POST /opportunities': created('opportunities.created', load.opportunity),
  'PUT /opportunities/:id': on('opportunities.changed', load.opportunity),
  'DELETE /opportunities/:id': on('opportunities.deleted', load.opportunity),
  'POST /opportunities/:id/open': on('opportunities.opened', load.opportunity),
  'POST /opportunities/:id/close': on('opportunities.closed', load.opportunity),
  'POST /opportunities/:id/archive': on('opportunities.archived', load.opportunity),
  'POST /opportunities/:id/unarchive': on('opportunities.unarchived', load.opportunity),
  'POST /opportunities/:id/duplicate': created('opportunities.copied', load.opportunity),
  'GET /opportunities/:id/applications': viewed(
    'opportunities.applicationsViewed',
    load.opportunity,
    { skip: ownApplicationsOnly },
  ),
  'GET /opportunities/:id/applications/export': exported(
    'opportunities.applicationsExported',
    load.opportunity,
  ),
  'GET /media/attachments/:id': viewed('opportunities.fileOpened', load.applicationFile, {
    skip: ({ user, before }) => !before || before.people?.includes(user.id) === true,
  }),
  'POST /opportunities/:id/applications': created('opportunities.applied', load.application),
  'PUT /opportunities/:id/applications/:applicationId': on(
    'opportunities.applicationChanged',
    load.application,
    application,
  ),
  'DELETE /opportunities/:id/applications/:applicationId': on(
    'opportunities.applicationWithdrawn',
    load.application,
    application,
  ),
  'POST /opportunities/:id/applications/:applicationId/approve': on(
    'opportunities.applicationApproved',
    load.application,
    application,
  ),
  'POST /opportunities/:id/applications/:applicationId/reject': on(
    'opportunities.applicationRejected',
    load.application,
    application,
  ),

  'POST /voting-sessions': created('voting.created', load.vote),
  [`PUT ${SESSION}`]: on('voting.changed', load.vote),
  [`DELETE ${SESSION}`]: on('voting.deleted', load.vote),
  [`POST ${SESSION}/archive`]: on('voting.archived', load.vote),
  [`POST ${SESSION}/unarchive`]: on('voting.unarchived', load.vote),
  [`POST ${SESSION}/duplicate`]: created('voting.copied', load.vote),
  [`PUT ${SESSION}/ballots`]: on('voting.ballotsChanged', load.vote),
  [`POST ${SESSION}/voters`]: on('voting.votersAdded', load.voters),
  [`POST ${SESSION}/voters/import`]: on('voting.votersImported', load.voters),
  [`POST ${SESSION}/voters/import-from-session`]: on('voting.votersImported', load.voters),
  [`DELETE ${SESSION}/voters/:ticketId`]: on('voting.voterRemoved', load.seat, seat),
  [`GET ${SESSION}/voters/export`]: exported('voting.votersExported', load.vote),
  [`PUT ${SESSION}/plan`]: on('voting.planned', load.vote),
  [`DELETE ${SESSION}/plan`]: on('voting.planCancelled', load.vote),
  [`POST ${SESSION}/start`]: on('voting.started', load.vote),
  [`POST ${SESSION}/extend`]: on('voting.extended', load.vote),
  [`POST ${SESSION}/stop`]: on('voting.stopped', load.vote),
  [`POST ${SESSION}/check-early-end`]: on('voting.endedEarly', load.vote, {
    readsAnswer: true,
    // Asking whether everybody has voted changes nothing by itself.
    skip: (context) => context.answer.ended !== true,
  }),
  [`POST ${SESSION}/tickets/:ticketId/reassign`]: on('voting.seatReassigned', load.seat, seat),
  [`POST ${SESSION}/tickets/:ticketId/guest-code`]: on('voting.guestCodeMade', load.seat, seat),
  [`PUT ${SESSION}/tickets/:ticketId/presence`]: on('voting.presenceChanged', load.seat, seat),
  [`POST ${SESSION}/immediate-results`]: on('voting.countRecorded', load.handCount),
  [`POST ${SESSION}/roll-call/results`]: on('voting.rollCallPublished', load.vote),
  [`POST ${SESSION}/publish-results`]: on('voting.resultsPublished', load.vote),
  [`GET ${SESSION}/results/export`]: exported('voting.resultsExported', load.vote, {
    // Published results are for everybody.
    skip: ({ before }) => before?.values?.resultsPublished === true,
  }),

  'POST /national-organisations': created('organisations.added', load.organisation),
  'PUT /national-organisations/:id': on('organisations.changed', load.organisation),
  'DELETE /national-organisations/:id': on('organisations.deleted', load.organisation),
  'POST /national-organisations/import': on('organisations.imported', load.organisations, {
    idFrom: '',
  }),
  'PUT /national-organisations/values': on('organisations.listChanged', load.organisations, {
    idFrom: '',
  }),

  'POST /regions': created('organisations.regionAdded', load.region),
  'PUT /regions/:id': on('organisations.regionChanged', load.region),
  'DELETE /regions/:id': on('organisations.regionDeleted', load.region),

  'PUT /voting-weights/:eventId': on('voting.weightsPublished', load.votingWeights, agenda),
  'DELETE /voting-weights/:eventId': on('voting.weightsWithdrawn', load.votingWeights, agenda),
  [`POST ${SESSION}/voters/from-weights`]: on('voting.votersImported', load.voters),

  // Without the names, because the address does not say which registration it is.
  'PUT /delegations/:eventId/:organisationId': on('delegations.registered', load.organisation, {
    idFrom: 'organisationId',
  }),
  'POST /delegations/:id/signature': on('delegations.signed', load.delegation),
  'POST /delegations/:id/proxy-answer': on('delegations.proxyAnswered', load.delegation),
  'POST /delegations/:id/review': on('delegations.reviewed', load.delegation),
  'DELETE /delegations/:id': on('delegations.deleted', load.delegation),
  [`POST ${SESSION}/registered-voters`]: on('voting.registeredVotersSeated', load.voters),

  'POST /starting-organisation/:eventId': on(
    'agenda.startingOrganisationPicked',
    load.startingOrganisation,
    agenda,
  ),

  'POST /decisions': created('decisions.added', load.pastDecision),
  'PUT /decisions/:id': on('decisions.changed', load.pastDecision),
  'DELETE /decisions/:id': on('decisions.deleted', load.pastDecision),
  'POST /decisions/import': on('decisions.imported'),
  'PUT /decisions/:id/register': on('decisions.voteChanged', load.voteInRegister),

  'POST /calendar': created('dashboard.deadlineCreated', load.calendarEntry),
  'PUT /calendar/:id': on('dashboard.deadlineChanged', load.calendarEntry),
  'DELETE /calendar/:id': on('dashboard.deadlineDeleted', load.calendarEntry),
  'POST /calendar/google': created('dashboard.googleCalendarLinked', load.googleCalendar),
  'PUT /calendar/google/:id': on('dashboard.googleCalendarLabelled', load.googleCalendar),
  'DELETE /calendar/google/:id': on('dashboard.googleCalendarUnlinked', load.googleCalendar),

  'POST /legal-documents': created('legal.added', load.legalDocument),
  'PUT /legal-documents/:id': on('legal.changed', load.legalDocument),
  'POST /legal-documents/:id/swap-sort': on('legal.moved', load.legalDocument),
  'DELETE /legal-documents/:id': on('legal.deleted', load.legalDocument),

  'POST /agenda/:eventId/motions': on('agenda.motionMade', load.agenda, agenda),
  'PUT /agenda/:eventId/motions/:id': on('agenda.motionHandled', load.motion),
  'DELETE /agenda/:eventId/motions/:id': on('agenda.motionWithdrawn', load.motion),
  'POST /agenda/:eventId/amendments': on('agenda.amendmentMade', load.agenda, agenda),
  'PUT /agenda/:eventId/amendments/:id': on('agenda.amendmentAnswered', load.agendaAmendment),
  'DELETE /agenda/:eventId/amendments/:id': on('agenda.amendmentWithdrawn', load.agendaAmendment),

  'PUT /badges/:id/rule': on('badges.ruleChanged', load.badge),

  'POST /topics/:id/reports/dismiss': on('topics.reportsDismissed', load.topic),
  'POST /topics/:id/reports/:reportId/confirm': on('topics.reportConfirmed', load.topic),

  'POST /rehearsal': on('rehearsal.started', undefined, { idFrom: '' }),
  'DELETE /rehearsal': on('rehearsal.ended', undefined, { idFrom: '' }),

  'GET /activity/export': exported('log.exported'),
};

/** Routes that change something and are left out of the log on purpose, with the reason. */
export const NOT_LOGGED: Record<string, string> = {
  [`POST ${SESSION}/vote`]:
    'The voter list of the vote says who has voted. A second record could only help to break its secrecy.',
  'POST /vote/guest/:sessionId': 'The same, for guests',
  [`POST ${SESSION}/roll-call/check-in`]: 'The attendance list says who is present',
  [`POST ${QUESTION}/upvotes`]: 'A small reaction',
  [`DELETE ${QUESTION}/upvotes`]: 'A small reaction',
  [`POST ${QUESTION}/answers/:answerId/claps`]: 'A small reaction',
  [`DELETE ${QUESTION}/answers/:answerId/claps`]: 'A small reaction',
  [`POST ${MESSAGE}/upvotes`]: 'A small reaction',
  [`DELETE ${MESSAGE}/upvotes`]: 'A small reaction',
  'POST /calendar/subscription': 'Somebody only shows the calendar to themselves',
  'DELETE /calendar/subscription': 'Somebody only shows the calendar to themselves',
  'POST /calendar/google/:id/refresh': 'The app does the same by itself every 15 minutes',
  'POST /drafts': 'Private until it is posted',
  'PUT /drafts/:id': 'Private until it is posted',
  'DELETE /drafts/:id': 'Private until it is posted',
  'PUT /agenda/:eventId/motions/:id/objection': 'Only the chair may see who objects',
  'DELETE /agenda/:eventId/motions/:id/objection': 'Only the chair may see who objects',
  'POST /notifications/read': 'Only the reader sees it',
  'PUT /notifications/settings': 'A choice about what somebody hears themselves',
  'PUT /notifications/follows/:type/:id': 'A choice about what somebody hears themselves',
  'DELETE /notifications/follows/:type/:id': 'A choice about what somebody hears themselves',
  'PUT /notifications/push': 'A choice about what somebody hears themselves',
  'POST /notifications/push/check': 'Only looks whether this phone is still known',
  'POST /notifications/push/remove': 'A choice about what somebody hears themselves',
  'POST /topics/similar-questions': 'Only looks up questions while somebody types',
  [`POST ${MESSAGE}/reports`]: 'Only the moderators may see who reports a question',
  'PUT /users/me/preferences': 'Only about their own account',
  'POST /media/images': 'Appears with the thing the file is used in',
  'POST /media/attachments': 'Appears with the thing the file is used in',
  'POST /auth/logout': 'Changes nothing for others',
  'POST /auth/dev/login': 'Signing in is recorded by core/auth/routes.ts',
};
