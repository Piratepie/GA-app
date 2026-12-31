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
  'voting.manage',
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

const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

/** Skips names this version does not know, and adds what a permission is useless without. */
export function toPermissionSet(names: Iterable<string>): Set<Permission> {
  const result = new Set([...names].filter(isPermission));
  if (result.has('topics.manage')) result.add('topics.review');
  if (result.has('voting.manage')) result.add('voting.view');
  if (result.has('agenda.manage')) result.add('agenda.propose');
  if (result.has('proposals.manage')) result.add('proposals.submit');
  if (result.has('rehearsal.manage')) result.add('rehearsal.join');
  if (result.has('dashboard.manage')) result.add('news.manage').add('calendar.manage');
  if (result.has('opportunities.manage')) result.add('opportunities.create');
  if (result.has('delegations.manage')) result.add('delegations.submit');
  return result;
}
