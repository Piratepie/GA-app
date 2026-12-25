import crypto from 'node:crypto';
import type { CalendarSubscriptionDto } from '@ga-app/shared';
import { checkMayLogIn } from '../../core/auth/service.js';
import { forbidden, notFound } from '../../core/errors.js';
import { webUrl } from '../../core/mail/notifications.js';
import { isAdminThroughTeam } from '../../core/permissions/index.js';
import type { AppDeps } from '../../types.js';
import { toIcal } from './feed.js';
import type { CalendarService } from './service.js';

const DAY_MS = 24 * 60 * 60_000;
const DAYS_BACK = 90;
const DAYS_AHEAD = 730;
/** A calendar app keeps asking for ever, also for somebody who left ESN. */
const DAYS_WITHOUT_LOGIN = 365;
const KEEP_FILE_MS = 60_000;

/**
 * Personal addresses with which people see the calendar in another calendar app. That app cannot
 * sign in, so whoever has the address can read the calendar. It has only what every member sees.
 */
export class CalendarSubscriptions {
  private latest: { madeAt: number; file: Promise<string> } | null = null;

  constructor(
    private readonly calendar: CalendarService,
    private readonly deps: AppDeps,
  ) {}

  async find(userId: string): Promise<CalendarSubscriptionDto> {
    const row = await this.deps.prisma.calendarSubscription.findUnique({ where: { userId } });
    return { address: row && this.addressOf(row.token) };
  }

  /** The same address again when there is one already, so that it keeps working on other devices. */
  async start(userId: string): Promise<CalendarSubscriptionDto> {
    if (!this.deps.rehearsal) {
      throw forbidden('NOT_IN_REHEARSAL', 'Other apps cannot reach a practice GA');
    }
    const { token } = await this.deps.prisma.calendarSubscription.upsert({
      where: { userId },
      create: { userId, token: crypto.randomBytes(24).toString('base64url') },
      update: {},
    });
    return { address: this.addressOf(token) };
  }

  async stop(userId: string): Promise<void> {
    await this.deps.prisma.calendarSubscription.deleteMany({ where: { userId } });
  }

  async read(token: string): Promise<string> {
    const { prisma } = this.deps;
    const row = await prisma.calendarSubscription.findUnique({
      where: { token },
      include: { user: true },
    });
    if (!row) throw notFound('SUBSCRIPTION_NOT_FOUND', 'This address does not work any more');
    const config = await prisma.appConfiguration.findUniqueOrThrow({ where: { id: 1 } });
    // Nobody signs in here, so whoever left or may not sign in any more has to be stopped here
    const isAdmin = row.user.isAdmin || isAdminThroughTeam(row.user, config);
    if (!isAdmin) checkMayLogIn(config, row.user);
    const lastLogin = row.user.lastLoginAt ?? row.createdAt;
    if (lastLogin.getTime() < Date.now() - DAYS_WITHOUT_LOGIN * DAY_MS) {
      throw forbidden('LOGIN_TOO_LONG_AGO', 'Sign in to the app to use this address again');
    }
    return this.currentFile(config);
  }

  /** Everybody gets the same file, so many calendar apps at once cost no more than one. */
  private currentFile(config: { appTitle: string; timezone: string }): Promise<string> {
    if (!this.latest || this.latest.madeAt < Date.now() - KEEP_FILE_MS) {
      const latest = { madeAt: Date.now(), file: this.makeFile(config) };
      latest.file.catch(() => {
        if (this.latest === latest) this.latest = null;
      });
      this.latest = latest;
    }
    return this.latest.file;
  }

  private async makeFile({ appTitle, timezone }: { appTitle: string; timezone: string }) {
    const now = new Date();
    const items = await this.calendar.listForMembers({
      from: new Date(now.getTime() - DAYS_BACK * DAY_MS),
      to: new Date(now.getTime() + DAYS_AHEAD * DAY_MS),
    });
    return toIcal(items, {
      name: appTitle,
      urlOf: (path) => webUrl(this.deps, path),
      timezone,
      now,
    });
  }

  private addressOf(token: string): string {
    return webUrl(this.deps, `/api/v1/calendar/subscription/${token}.ics`);
  }
}
