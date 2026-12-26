import { apiAs } from '../../setup/api-client.js';
import { expectOk } from '../../setup/expect-ok.js';
import type { TestAppBundle } from '../../setup/test-app.js';

export interface DashboardFixtures {
  communicationId: string;
  entryId: string;
  googleCalendarId: string;
  linkId: string;
  otherLinkId: string;
  legalId: string;
  otherLegalId: string;
  /** A custom badge that `delegate_nl` has. */
  badgeId: string;
}

export const COMMUNICATION = {
  name: 'Update',
  brief: 'Short',
  content: '<p>Long</p>',
  date: '2026-05-01T10:00:00Z',
};
export const ENTRY = { name: 'Motions', startsAt: '2026-05-01T10:00:00Z' };
export const GOOGLE_CALENDAR = {
  name: 'GA team',
  address:
    'https://calendar.google.com/calendar/ical/new%40group.calendar.google.com/public/basic.ics',
};
export const LINK = { name: 'Handbook', url: 'https://example.org' };
export const LEGAL = { title: 'Privacy', content: '<p>Text</p>', isPublished: true };
export const BADGE = { name: 'Hero', description: 'Helped a lot' };

export async function createDashboardFixtures(bundle: TestAppBundle): Promise<DashboardFixtures> {
  // The configuration row decides who is a manager, so sign in as the administrator only
  const admin = await apiAs(bundle, 'admin');
  const create = async (path: string, body: object) =>
    (await expectOk(admin<{ id: string }>('POST', path, body))).id;

  const badgeId = await create('/badges', BADGE);
  await expectOk(admin('POST', `/users/delegate_nl/badges/${badgeId}`));
  // `/users/me/badges/:badgeId` only finds a badge that the caller has
  for (const userId of ['banned_user', 'dashboard_mgr', 'opp_mgr', 'admin']) {
    await expectOk(admin('POST', `/users/${userId}/badges/${badgeId}`));
  }
  const googleCalendar = await bundle.prismaHandle.prisma.googleCalendar.create({
    data: { name: 'GA team', path: '/calendar/ical/x', refreshedAt: new Date(), contentHash: '' },
  });
  return {
    communicationId: await create('/communications', COMMUNICATION),
    entryId: await create('/calendar', ENTRY),
    googleCalendarId: googleCalendar.id,
    linkId: await create('/useful-links', LINK),
    otherLinkId: await create('/useful-links', LINK),
    legalId: await create('/legal-documents', LEGAL),
    otherLegalId: await create('/legal-documents', LEGAL),
    badgeId,
  };
}
