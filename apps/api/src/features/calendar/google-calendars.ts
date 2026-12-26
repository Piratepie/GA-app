import crypto from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import type {
  GoogleCalendarDto,
  GoogleCalendarProblem,
  GoogleCalendarsDto,
  LabelGoogleCalendarInput,
  LinkGoogleCalendarInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import type { GoogleCalendar, GoogleCalendarEvent } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { icalPathOf } from './google-address.js';
import { toDescription } from './google-description.js';
import { type IcalEvent, readIcal } from './ical.js';

const REFRESH_JOB = 'google-calendars';
const MAX_CALENDARS = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const DAY_MS = 24 * 60 * 60_000;
/** Which events the app copies: a year back, and two years ahead. */
const DAYS_BACK = 365;
const DAYS_AHEAD = 730;
/** After this many days without a calendar from Google, its events disappear from the app. */
const KEEP_DAYS = 14;
/** The default of 5 seconds is short for thousands of events on a small server. */
const STORE = { timeout: 60_000 };

/** Only says what kind of problem it is. The address must not end up in a log or an answer. */
class GoogleCalendarError extends Error {
  constructor(readonly problem: GoogleCalendarProblem) {
    super(problem);
  }
}

/** Events from Google Calendar. The app keeps a copy, so they stay when Google does not answer. */
export class GoogleCalendars {
  constructor(private readonly deps: AppDeps) {}

  async list(): Promise<GoogleCalendarsDto> {
    const rows = await this.deps.prisma.googleCalendar.findMany({ orderBy: { name: 'asc' } });
    return { calendars: rows.map(toDto) };
  }

  async link({ name, address, type }: LinkGoogleCalendarInput): Promise<GoogleCalendarDto> {
    if (!this.deps.rehearsal) {
      throw forbidden('NOT_IN_REHEARSAL', 'A practice GA does not contact Google');
    }
    const path = icalPathOf(address);
    if (!path) throw badRequest('NO_GOOGLE_CALENDAR', 'This is not the address of a calendar');
    const { googleCalendar } = this.deps.prisma;
    if (await googleCalendar.findUnique({ where: { path } })) {
      throw conflict('GOOGLE_CALENDAR_LINKED', 'This calendar is linked already');
    }
    if ((await googleCalendar.count()) >= MAX_CALENDARS) {
      throw conflict('TOO_MANY_GOOGLE_CALENDARS', `At most ${MAX_CALENDARS} calendars`);
    }
    const file = await this.download(path).catch(toAppError);
    const events = await read(file).catch(toAppError);
    const id = crypto.randomUUID();
    const rows = await toRows(id, events);
    const calendar = await this.deps.prisma.$transaction(async (tx) => {
      const data = { id, name, path, type, refreshedAt: new Date(), contentHash: file.hash };
      const created = await tx.googleCalendar.create({ data });
      await tx.googleCalendarEvent.createMany({ data: rows });
      return created;
    }, STORE);
    return toDto(calendar);
  }

  async label(id: string, { type }: LabelGoogleCalendarInput): Promise<GoogleCalendarDto> {
    return toDto(await this.deps.prisma.googleCalendar.update({ where: { id }, data: { type } }));
  }

  async unlink(id: string): Promise<void> {
    await this.deps.prisma.googleCalendar.delete({ where: { id } });
  }

  async refresh(id: string): Promise<GoogleCalendarDto> {
    const calendar = await this.deps.prisma.googleCalendar.findUnique({ where: { id } });
    if (!calendar) throw notFound('GOOGLE_CALENDAR_NOT_FOUND', 'This calendar is not linked');
    return toDto(await this.refreshed(calendar));
  }

  async refreshAll(): Promise<void> {
    for (const calendar of await this.deps.prisma.googleCalendar.findMany()) {
      try {
        await this.refreshed(calendar);
      } catch (err) {
        // For example because somebody unlinked it in the meantime
        this.deps.logger.warn({ err, id: calendar.id }, 'Could not store a Google Calendar');
      }
    }
  }

  private async refreshed(calendar: GoogleCalendar): Promise<GoogleCalendar> {
    const { id } = calendar;
    try {
      const file = await this.download(calendar.path);
      const isSame = file.hash === calendar.contentHash;
      const rows = isSame ? null : await toRows(id, await read(file));
      return await this.store(id, file, rows);
    } catch (err) {
      if (!(err instanceof GoogleCalendarError)) throw err;
      const { problem } = err;
      this.deps.logger.warn({ id, problem }, 'Could not refresh a Google Calendar');
      return this.storeProblem(calendar, problem);
    }
  }

  /** The copy stays for a while, but not for ever: somebody may have stopped sharing it. */
  private async storeProblem({ id, refreshedAt }: GoogleCalendar, problem: GoogleCalendarProblem) {
    const { prisma } = this.deps;
    if (refreshedAt.getTime() > Date.now() - KEEP_DAYS * DAY_MS) {
      return prisma.googleCalendar.update({ where: { id }, data: { problem } });
    }
    await prisma.googleCalendarEvent.deleteMany({ where: { calendarId: id } });
    // Without the hash, everything is read again once Google answers
    return prisma.googleCalendar.update({ where: { id }, data: { problem, contentHash: '' } });
  }

  private async download(path: string): Promise<CalendarFile> {
    let response: Response;
    try {
      response = await fetch(new URL(path, this.deps.env.GOOGLE_CALENDAR_URL), {
        headers: { Accept: 'text/calendar' },
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return toFile(await readLimited(response));
    } catch (err) {
      throw err instanceof GoogleCalendarError ? err : new GoogleCalendarError('UNREACHABLE');
    }
    await response.body?.cancel();
    const isGone = [401, 403, 404, 410].includes(response.status);
    throw new GoogleCalendarError(isGone ? 'NOT_FOUND' : 'UNREACHABLE');
  }

  /** Replaces the copy. Without rows, only says that Google answered and nothing changed. */
  private store(
    id: string,
    { hash }: CalendarFile,
    rows: EventRow[] | null,
  ): Promise<GoogleCalendar> {
    return this.deps.prisma.$transaction(async (tx) => {
      // First, so that two refreshes at the same time wait for each other
      const calendar = await tx.googleCalendar.update({
        where: { id },
        data: { refreshedAt: new Date(), problem: null, contentHash: hash },
      });
      if (rows) {
        await tx.googleCalendarEvent.deleteMany({ where: { calendarId: id } });
        await tx.googleCalendarEvent.createMany({ data: rows });
      }
      return calendar;
    }, STORE);
  }
}

export async function registerGoogleCalendarJob(deps: AppDeps): Promise<void> {
  const calendars = new GoogleCalendars(deps);
  await deps.jobs.schedule(REFRESH_JOB, '*/15 * * * *', () => calendars.refreshAll());
}

interface CalendarFile {
  text: string;
  hash: string;
  from: Date;
  to: Date;
}

function toFile(text: string): CalendarFile {
  if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) throw new GoogleCalendarError('UNREADABLE');
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  // Google puts the time of the download in every event. The day is part of it, because the period
  // moves along.
  const content = text.replace(/^DTSTAMP:.*$/gm, '');
  return {
    text,
    hash: crypto.createHash('sha256').update(`${today}\n${content}`).digest('hex'),
    from: new Date(today - DAYS_BACK * DAY_MS),
    to: new Date(today + DAYS_AHEAD * DAY_MS),
  };
}

async function readLimited(response: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new GoogleCalendarError('UNREADABLE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const read = (file: CalendarFile) =>
  readIcal(file).catch(() => {
    throw new GoogleCalendarError('UNREADABLE');
  });

type EventRow = GoogleCalendarEvent;

/** Pauses now and then, because cleaning the texts of a large calendar takes a while. */
async function toRows(calendarId: string, events: IcalEvent[]): Promise<EventRow[]> {
  const rows: EventRow[] = [];
  // Every time of a repeating event has the same description
  const descriptions = new Map<string, string>();
  for (const [index, { key, name, location, description, ...times }] of events.entries()) {
    if (index % 50 === 0) await setImmediate();
    const cleaned = descriptions.get(description) ?? toDescription(description);
    descriptions.set(description, cleaned);
    rows.push({
      id: crypto.createHash('sha256').update(`${calendarId}\n${key}`).digest('hex').slice(0, 32),
      calendarId,
      name: name.slice(0, 200),
      location: location.slice(0, 500),
      description: cleaned,
      ...times,
    });
  }
  return rows;
}

function toDto({ id, name, type, refreshedAt, problem }: GoogleCalendar): GoogleCalendarDto {
  return {
    id,
    name,
    type,
    refreshedAt: iso(refreshedAt),
    problem: problem as GoogleCalendarProblem | null,
  };
}

function toAppError(err: unknown): never {
  if (!(err instanceof GoogleCalendarError)) throw err;
  throw badRequest(`GOOGLE_CALENDAR_${err.problem}`, 'Google did not give this calendar');
}
