import fs from 'node:fs/promises';
import path from 'node:path';
import { REHEARSAL_PATH, type RehearsalStatusDto } from '@ga-app/shared';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { ActivityLog } from '../core/activity/index.js';
import { BadgeAwarder } from '../core/badges/awarder.js';
import { createPrismaHandle } from '../core/db/prisma.js';
import { AppError, conflict, notFound } from '../core/errors.js';
import type { JobQueue } from '../core/jobs/queue.js';
import { MailService } from '../core/mail/service.js';
import type { MailTransport } from '../core/mail/transport.js';
import { Notifier } from '../core/notifications/notifier.js';
import { PushSender } from '../core/push/sender.js';
import { RealtimeHub } from '../core/realtime/hub.js';
import { StatisticsRecorder } from '../core/statistics/recorder.js';
import { LocalStorageAdapter } from '../core/storage/local-adapter.js';
import type { Env } from '../env.js';
import type { AppDeps, AppEnv } from '../types.js';
import type { RehearsalControls } from './controls.js';
import {
  dropDatabase,
  findComplete,
  markComplete,
  type RehearsalDatabase,
  recreateDatabase,
  rehearsalDatabaseOf,
} from './database.js';
import { createPracticeRoutes } from './practice-routes.js';
import { createSampleGa } from './sample-ga.js';

/** The part of a Hono app that this file needs. */
export interface PracticeApp {
  fetch: (request: Request, env?: unknown) => Response | Promise<Response>;
  request: (path: string, init: RequestInit) => Response | Promise<Response>;
  route: (path: string, routes: OpenAPIHono<AppEnv>) => unknown;
}

interface RunningRehearsal {
  app: PracticeApp;
  startedAt: Date;
  close: () => Promise<void>;
}

/** Nobody gets an e-mail from a practice GA, also not when somebody types a real address. */
const noMail: MailTransport = { send: async () => ({ messageId: 'rehearsal' }) };

/**
 * Deadlines are also checked on each request, so a practice GA works without background jobs. Only
 * a planned vote needs somebody to open it: see `openPlannedVotes`.
 */
const noJobs: JobQueue = {
  start: async () => undefined,
  stop: async () => undefined,
  enqueueEmail: async () => null,
  schedule: async () => undefined,
  runAt: async () => undefined,
};

const PLANNED_VOTES_INTERVAL_MS = 10_000;

/**
 * Runs the practice GA: the same app a second time, with a database, files, live updates and
 * sign-ins of its own. It never gets anything that could change the real GA.
 */
export class RehearsalHost implements RehearsalControls {
  private running: RunningRehearsal | null = null;
  private isBusy = false;

  constructor(
    private readonly real: Pick<AppDeps, 'env' | 'logger' | 'prisma' | 'casProvider'>,
    private readonly createApp: (deps: AppDeps) => { app: PracticeApp },
    private readonly openPlannedVotes: (deps: AppDeps) => Promise<void>,
  ) {}

  status(): RehearsalStatusDto {
    return {
      isRunning: this.running !== null,
      startedAt: this.running?.startedAt.toISOString() ?? null,
    };
  }

  /** Picks up the practice GA from before a restart. A leftover that cannot be used is removed. */
  async resume(): Promise<void> {
    const realUrl = this.real.env.DATABASE_URL;
    const startedAt = await findComplete(realUrl);
    if (startedAt) {
      this.running = this.open(rehearsalDatabaseOf(realUrl), startedAt).running;
    } else {
      await this.remove();
    }
  }

  start(): Promise<RehearsalStatusDto> {
    return this.exclusively(async () => {
      await this.closeRunning();
      const startedAt = new Date();
      try {
        const database = await recreateDatabase(this.real.env.DATABASE_URL);
        await this.removeFiles();
        const { deps, running } = this.open(database, startedAt);
        try {
          await createSampleGa(deps, running.app.request, this.real.prisma);
          await markComplete(this.real.env.DATABASE_URL, startedAt);
        } catch (err) {
          await running.close();
          throw err;
        }
        this.running = running;
      } catch (err) {
        this.real.logger.error({ err }, 'Could not start the practice GA');
        await this.remove().catch(() => undefined);
        throw new AppError(500, 'REHEARSAL_FAILED', 'The practice GA could not be started');
      }
      return this.status();
    });
  }

  stop(): Promise<void> {
    return this.exclusively(async () => {
      await this.closeRunning();
      await this.remove();
    });
  }

  /** Closes the connections, but keeps the practice GA for the next start of the app. */
  async closeRunning(): Promise<void> {
    const { running } = this;
    this.running = null;
    await running?.close();
  }

  async handle(request: Request, connection: unknown): Promise<Response> {
    if (!this.running)
      throw notFound('REHEARSAL_NOT_RUNNING', 'There is no rehearsal at the moment');
    const url = new URL(request.url);
    url.pathname = url.pathname.slice(REHEARSAL_PATH.length);
    // ESN Accounts would sign in the real person; here people choose somebody to play
    if (url.pathname.startsWith('/api/v1/auth/cas/')) {
      throw notFound('NOT_FOUND', 'A rehearsal does not use ESN Accounts');
    }
    const response = await this.running.app.fetch(new Request(url, request), connection);
    return labelDownload(response);
  }

  private open(database: RehearsalDatabase, startedAt: Date) {
    const { logger: realLogger, casProvider } = this.real;
    const logger = realLogger.child({ rehearsal: true });
    const env = this.practiceEnv(database);
    const handle = createPrismaHandle(database.url);
    handle.pool.on('error', (err) => logger.warn({ err }, 'Lost a connection of the practice GA'));
    const { prisma } = handle;
    const realtime = new RealtimeHub();
    // The practice settings have notifications on phones switched off, see sample-ga.ts
    const push = new PushSender(prisma, env, logger);
    const deps: AppDeps = {
      env,
      logger,
      prisma,
      storage: new LocalStorageAdapter(env.STORAGE_LOCAL_DIR),
      mail: new MailService(prisma, noMail, env, logger),
      realtime,
      jobs: noJobs,
      notifier: new Notifier(prisma, realtime, push, logger),
      push,
      casProvider,
      oauthProvider: null,
      devProvider: null,
      badges: new BadgeAwarder(prisma, logger),
      statistics: new StatisticsRecorder(prisma, env.STATS_HMAC_SECRET, logger),
      rehearsal: null,
      activity: new ActivityLog(prisma, logger),
    };
    const { app } = this.createApp(deps);
    app.route('/api/v1/practice', createPracticeRoutes(deps, app.request));
    const timer = setInterval(() => {
      this.openPlannedVotes(deps).catch((err) =>
        logger.error({ err }, 'Could not open the planned votes of the practice GA'),
      );
    }, PLANNED_VOTES_INTERVAL_MS);
    timer.unref();
    const running: RunningRehearsal = {
      app,
      startedAt,
      close: async () => {
        clearInterval(timer);
        realtime.closeAll();
        await handle.disconnect();
      },
    };
    return { deps, running };
  }

  private practiceEnv(database: RehearsalDatabase): Env {
    const { env } = this.real;
    return {
      ...env,
      DATABASE_URL: database.url,
      // For links and QR codes, so that a phone that scans one lands in the practice GA
      APP_ORIGIN: `${env.APP_ORIGIN.replace(/\/+$/, '')}${REHEARSAL_PATH}`,
      SESSION_COOKIE_NAME: 'ga_rehearsal',
      STORAGE_LOCAL_DIR: this.filesDir(),
      AUTH_PROVIDER: 'cas',
      DEV_AUTH_ENABLED: 'false',
      OAUTH_CLIENT_ID: undefined,
      OAUTH_CLIENT_SECRET: undefined,
      BOOTSTRAP_ADMIN: undefined,
      STATIC_WEB_DIR: undefined,
    };
  }

  private filesDir(): string {
    return path.join(this.real.env.STORAGE_LOCAL_DIR, 'rehearsal');
  }

  private async removeFiles(): Promise<void> {
    await fs.rm(this.filesDir(), { recursive: true, force: true });
  }

  private async remove(): Promise<void> {
    await dropDatabase(this.real.env.DATABASE_URL);
    await this.removeFiles();
  }

  private async exclusively<T>(fn: () => Promise<T>): Promise<T> {
    if (this.isBusy) {
      throw conflict('REHEARSAL_BUSY', 'The practice GA is being started or ended right now');
    }
    this.isBusy = true;
    try {
      return await fn();
    } finally {
      this.isBusy = false;
    }
  }
}

/** Results of a practice vote must not pass for real ones once they are in somebody's downloads. */
function labelDownload(response: Response): Response {
  const disposition = response.headers.get('content-disposition');
  if (!disposition?.startsWith('attachment')) return response;
  const headers = new Headers(response.headers);
  headers.set(
    'content-disposition',
    disposition
      .replace('filename="', 'filename="REHEARSAL-')
      .replace("filename*=UTF-8''", "filename*=UTF-8''REHEARSAL-"),
  );
  return new Response(response.body, { status: response.status, headers });
}
