import type {
  CalendarEntryDto,
  CalendarSubscriptionDto,
  OpportunityDto,
  SaveCalendarEntryPayload,
} from '@ga-app/shared';
import { resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarRepository } from '../../src/features/calendar/repository.js';
import { CalendarService } from '../../src/features/calendar/service.js';
import { CalendarSubscriptions } from '../../src/features/calendar/subscriptions.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

const PATH = '/calendar/subscription';
const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60_000).toISOString();

describe('The calendar in other calendar apps (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterAll(async () => {
    vi.useRealTimers();
    await bundle.cleanup();
  });

  /** The file stays in memory for a minute. */
  const waitAMinute = () => vi.setSystemTime(Date.now() + 61_000);

  beforeEach(async () => {
    waitAMinute();
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    [admin, nl] = await Promise.all([apiAs(bundle, 'admin'), apiAs(bundle, 'delegate_nl')]);
  });

  const start = async (client: ApiClient) => {
    const { address } = await expectOk(client<CalendarSubscriptionDto>('POST', PATH));
    if (!address) throw new Error('No address');
    return address;
  };
  /** Without a cookie, like Google does it. */
  const open = async (address: string) => bundle.app.request(new URL(address).pathname);
  const createEntry = (payload: Partial<SaveCalendarEntryPayload>) =>
    expectOk(
      admin<CalendarEntryDto>('POST', '/calendar', {
        name: 'Registration',
        startsAt: inDays(5),
        ...payload,
      }),
    );
  const createOpportunity = (payload: object) =>
    expectOk(
      admin<OpportunityDto>('POST', '/opportunities', {
        contactEmail: 'team@esn.test',
        publishedSince: '2026-01-01T00:00:00Z',
        ...payload,
      }),
    );

  it('gives everybody their own address, which stops when they want', async () => {
    expect(await expectOk(nl('GET', PATH))).toEqual({ address: null });
    const address = await start(nl);
    expect(await start(nl)).toBe(address);
    expect(await expectOk(nl('GET', PATH))).toEqual({ address });
    expect(await start(admin)).not.toBe(address);

    const response = await open(address);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(response.headers.get('cache-control')).toContain('private');

    await expectOk(nl('DELETE', PATH));
    expect((await open(address)).status).toBe(404);
    expect(await start(nl)).not.toBe(address);
  });

  it('shows changes, and what the app knows by itself', async () => {
    const address = await start(nl);
    const { id } = await createEntry({ name: 'Registration' });
    await createOpportunity({ name: 'Auditor', willCloseAt: inDays(10) });
    await createEntry({ name: 'Long ago', startsAt: inDays(-100) });
    const file = await (await open(address)).text();
    expect(file).toContain('SUMMARY:Registration');
    expect(file).toContain('SUMMARY:Applications close: Auditor');
    expect(file).not.toContain('Long ago');

    await admin('PUT', `/calendar/${id}`, { name: 'Check-in', startsAt: inDays(6) });
    expect(await (await open(address)).text()).toBe(file);
    waitAMinute();
    const later = await (await open(address)).text();
    expect(later).toContain('SUMMARY:Check-in');
    expect(later).not.toContain('Registration');
    expect(later).toContain(`UID:${id}@`);
  });

  it('never shows a draft, also not in the file of an administrator', async () => {
    const willCloseAt = inDays(10);
    const draft = await createOpportunity({
      name: 'Secret position',
      willCloseAt,
      publishedSince: null,
    });
    await createEntry({ links: [{ type: 'OPPORTUNITY', id: draft.id }] });
    const file = await (await open(await start(admin))).text();
    expect(file).toContain('SUMMARY:Registration');
    expect(file).not.toContain('Secret position');
  });

  it('stops for somebody who may not sign in any more, or has not for a year', async () => {
    const { prisma } = bundle.prismaHandle;
    const setCountries = (allowedCountries: string[]) =>
      prisma.appConfiguration.update({ where: { id: 1 }, data: { allowedCountries } });
    const setLastLogin = (days: number) =>
      prisma.user.update({
        where: { id: 'delegate_nl' },
        data: { lastLoginAt: new Date(inDays(-days)) },
      });
    const address = await start(nl);
    const ofAdmin = await start(admin);

    await setCountries(['Nowhere']);
    expect((await open(address)).status).toBe(403);
    expect((await open(ofAdmin)).status).toBe(200);
    // The GA Chairing Team administers the app, so they may always sign in
    await prisma.user.update({
      where: { id: 'delegate_nl' },
      data: { roles: ['International.agmChair'] },
    });
    expect((await open(address)).status).toBe(200);
    await setCountries([]);
    await setLastLogin(366);
    expect((await open(address)).status).toBe(403);
    await setLastLogin(1);
    expect((await open(address)).status).toBe(200);
  });

  it('goes away together with the account', async () => {
    const address = await start(nl);
    await bundle.prismaHandle.prisma.user.delete({ where: { id: 'delegate_nl' } });
    expect((await open(address)).status).toBe(404);
  });

  it('gives no address in a practice GA', async () => {
    const practice = { ...bundle.deps, rehearsal: null };
    const calendar = new CalendarService(new CalendarRepository(practice.prisma), practice);
    await expect(
      new CalendarSubscriptions(calendar, practice).start('delegate_nl'),
    ).rejects.toMatchObject({ code: 'NOT_IN_REHEARSAL' });
  });
});
