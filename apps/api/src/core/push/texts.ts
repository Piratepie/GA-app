import type { NotificationEvent } from '@ga-app/shared';

/**
 * The first line of a notification on a phone. The server writes these, because a closed app
 * cannot. A test checks that they are the same as in the translation file of the web app.
 */
export const PUSH_TEXTS: Record<NotificationEvent, string> = {
  'agenda.provisional': 'The provisional agenda is out',
  'agenda.final': 'The final agenda is out',
  'agenda.deadline': 'The agenda has to go out soon',
  'agenda.amended': 'Somebody proposes to change the agenda',
  'agenda.amendmentAccepted': 'Your amendment to the agenda was accepted',
  'agenda.amendmentDeclined': 'Your amendment to the agenda was declined',
  'voting.opened': 'Voting opened',
  'voting.notOpened': 'A planned vote could not open',
  'speaking.next': 'You are next to speak',
  'speaking.floor': 'You have the floor',
  'speaking.covered': 'Your question was already covered',
  'speaking.rejected': 'The chair rejected your question',
  'proposal.amended': 'An amendment was published',
  'proposal.amendmentDecided': 'An amendment was decided',
  'proposal.adopted': 'The proposal was adopted',
  'proposal.rejected': 'The proposal was rejected',
  'proposal.withdrawn': 'The proposal was withdrawn',
  'topic.changed': 'The topic was changed',
  'topic.opened': 'The topic opened',
  'topic.closed': 'The topic closed',
  'topic.question': 'A new question',
  'topic.answer': 'A new answer',
  'delegation.proxyAsked': 'You are asked to hold a proxy',
  'delegation.proxyAccepted': 'Your proxy was accepted',
  'delegation.proxyDeclined': 'Your proxy was declined',
  'data.deletion': 'Old personal data will be deleted',
};

export const DEVICE_ADDED_TEXT = 'Notifications are on for this device';
