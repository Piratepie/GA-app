/**
 * Everything a permission role can allow. Administrators can always do all of it; managing roles,
 * bans, members' data and the settings of the app stays with them.
 */
export const PERMISSIONS = [
  'agenda.manage',
  'agenda.propose',
  'proposals.submit',
  'proposals.manage',
  'decisions.manage',
  'topics.manage',
  'topics.review',
  'organisations.manage',
  'voting.view',
  'voting.create',
  'voting.setup',
  'voting.run',
  'voting.checkin',
  'voting.seats',
  'voting.publish',
  'voting.delete',
  'delegations.submit',
  'delegations.manage',
  'opportunities.create',
  'opportunities.manage',
  'dashboard.manage',
  'news.manage',
  'calendar.manage',
  'categories.manage',
  'emails.manage',
  'badges.manage',
  'statistics.view',
  'rehearsal.join',
  'rehearsal.manage',
  'activity.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** The part that can also be given for one single vote. Scrutineers of a vote have all of these. */
export const SESSION_PERMISSIONS = [
  'voting.view',
  'voting.setup',
  'voting.run',
  'voting.checkin',
  'voting.seats',
  'voting.publish',
] as const satisfies readonly Permission[];

export type SessionPermission = (typeof SESSION_PERMISSIONS)[number];

const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

/** Skips names this version does not know, and adds what a permission is useless without. */
export function toPermissionSet(names: Iterable<string>): Set<Permission> {
  const result = new Set([...names].filter(isPermission));
  if (result.has('topics.manage')) result.add('topics.review');
  if (result.has('voting.delete')) result.add('voting.view');
  if (result.has('agenda.manage')) result.add('agenda.propose');
  if (result.has('proposals.manage')) result.add('proposals.submit');
  if (result.has('rehearsal.manage')) result.add('rehearsal.join');
  if (result.has('dashboard.manage')) result.add('news.manage').add('calendar.manage');
  if (result.has('opportunities.manage')) result.add('opportunities.create');
  if (result.has('delegations.manage')) result.add('delegations.submit');
  return result;
}

export function sessionPart(permissions: ReadonlySet<Permission>): SessionPermission[] {
  return SESSION_PERMISSIONS.filter((permission) => permissions.has(permission));
}
