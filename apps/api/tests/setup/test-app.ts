import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import { ActivityLog } from '../../src/core/activity/index.js';
import { CasProvider } from '../../src/core/auth/cas-provider.js';
import { DevProvider } from '../../src/core/auth/dev-provider.js';
import { createOAuthProvider } from '../../src/core/auth/oauth-provider.js';
import { BadgeAwarder } from '../../src/core/badges/awarder.js';
import { createPrismaHandle, type PrismaHandle } from '../../src/core/db/prisma.js';
import { InMemoryJobQueue } from '../../src/core/jobs/queue.js';
import { createLogger } from '../../src/core/logger.js';
import { MailService } from '../../src/core/mail/service.js';
import { InMemoryMailTransport } from '../../src/core/mail/transport.js';
import { Notifier } from '../../src/core/notifications/notifier.js';
import { PushSender } from '../../src/core/push/sender.js';
import { RealtimeHub } from '../../src/core/realtime/hub.js';
import { StatisticsRecorder } from '../../src/core/statistics/recorder.js';
import { LocalStorageAdapter } from '../../src/core/storage/local-adapter.js';
import { type Env, isDevAuthEnabled, parseEnv } from '../../src/env.js';
import { openPlannedVotes } from '../../src/features/voting/planned-opening.js';
import { RehearsalHost } from '../../src/rehearsal/host.js';
import type { AppDeps } from '../../src/types.js';

export interface TestAppBundle {
  app: ReturnType<typeof createApp>['app'];
  deps: AppDeps;
  rehearsal: RehearsalHost;
  prismaHandle: PrismaHandle;
  mailTransport: InMemoryMailTransport;
  jobQueue: InMemoryJobQueue;
  storageDir: string;
  cleanup: () => Promise<void>;
}

export function makeTestEnv(overrides: Partial<Record<keyof Env, string>> = {}): Env {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '3000',
    HOST: '127.0.0.1',
    DATABASE_URL: 'postgresql://assembly:assembly@127.0.0.1:5432/assembly_test',
    APP_ORIGIN: 'http://localhost:5173',
    API_ORIGIN: 'http://localhost:3000',
    AUTH_PROVIDER: 'cas',
    DEV_AUTH_ENABLED: 'true',
    CAS_URL: 'http://127.0.0.1:8080',
    // Nothing listens there: tests never contact Google
    GOOGLE_CALENDAR_URL: 'http://127.0.0.1:1',
    CAS_VALIDATE_PATH: '/p3/serviceValidate',
    SESSION_SECRET: 'test-session-secret-0123456789abcdef',
    SESSION_TTL_DAYS: '7',
    STATS_HMAC_SECRET: 'test-stats-hmac-secret-0123456789abcdef',
    STORAGE_DRIVER: 'local',
    STORAGE_LOCAL_DIR: '/tmp/ga-app-test',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: '1025',
    SMTP_SECURE: 'false',
    MAIL_FROM: 'ESN Assembly Test <no-reply@test.local>',
    LOG_LEVEL: 'silent',
    JOBS_ENABLED: 'false',
    ...overrides,
  });
}

/** Tests never contact a push service. */
const refuseToSend = () => Promise.reject(new Error('Not in a test'));

export async function createTestAppBundle(
  databaseUrl: string,
  envOverrides: Partial<Record<keyof Env, string>> = {},
  sendPush: ConstructorParameters<typeof PushSender>[3] = refuseToSend,
): Promise<TestAppBundle> {
  const storageDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ga-app-storage-'));
  const env = makeTestEnv({
    DATABASE_URL: databaseUrl,
    STORAGE_LOCAL_DIR: storageDir,
    ...envOverrides,
  });

  const logger = createLogger('silent');
  const prismaHandle = createPrismaHandle(databaseUrl);
  const storage = new LocalStorageAdapter(storageDir);
  const mailTransport = new InMemoryMailTransport();
  const mail = new MailService(prismaHandle.prisma, mailTransport, env, logger);
  const realtime = new RealtimeHub();
  const jobQueue = new InMemoryJobQueue();
  const casProvider = new CasProvider({
    casUrl: env.CAS_URL,
    validatePath: env.CAS_VALIDATE_PATH,
  });
  const devProvider = isDevAuthEnabled(env) ? new DevProvider(env) : null;
  const badges = new BadgeAwarder(prismaHandle.prisma, logger);
  const push = new PushSender(prismaHandle.prisma, env, logger, sendPush);
  const notifier = new Notifier(prismaHandle.prisma, realtime, push, logger);
  const statistics = new StatisticsRecorder(prismaHandle.prisma, env.STATS_HMAC_SECRET, logger);

  const { prisma } = prismaHandle;
  const rehearsal = new RehearsalHost(
    { env, logger, prisma, casProvider },
    createApp,
    openPlannedVotes,
  );

  const deps: AppDeps = {
    env,
    logger,
    prisma: prismaHandle.prisma,
    storage,
    mail,
    realtime,
    jobs: jobQueue,
    notifier,
    push,
    casProvider,
    oauthProvider: createOAuthProvider(env),
    devProvider,
    badges,
    statistics,
    rehearsal,
    activity: new ActivityLog(prismaHandle.prisma, logger),
  };

  const { app } = createApp(deps);

  return {
    app,
    deps,
    rehearsal,
    prismaHandle,
    mailTransport,
    jobQueue,
    storageDir,
    cleanup: async () => {
      realtime.closeAll();
      await rehearsal.closeRunning();
      await prismaHandle.disconnect();
      await fsp.rm(storageDir, { recursive: true, force: true });
    },
  };
}
