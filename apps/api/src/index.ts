import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { ActivityLog } from './core/activity/index.js';
import { CasProvider } from './core/auth/cas-provider.js';
import { DevProvider } from './core/auth/dev-provider.js';
import { createOAuthProvider } from './core/auth/oauth-provider.js';
import { BadgeAwarder } from './core/badges/awarder.js';
import { ensureDefaults } from './core/db/defaults.js';
import { createPrismaHandle } from './core/db/prisma.js';
import { InMemoryJobQueue, PgBossJobQueue } from './core/jobs/queue.js';
import { createLogger } from './core/logger.js';
import { MailService } from './core/mail/service.js';
import { SmtpMailTransport } from './core/mail/transport.js';
import { Notifier } from './core/notifications/notifier.js';
import { PushSender } from './core/push/sender.js';
import { RealtimeHub } from './core/realtime/hub.js';
import { StatisticsRecorder } from './core/statistics/recorder.js';
import { LocalStorageAdapter } from './core/storage/local-adapter.js';
import { assertSafeProductionConfig, isDevAuthEnabled, parseEnv } from './env.js';
import { registerAgendaJobs } from './features/agenda/jobs.js';
import { registerGoogleCalendarJob } from './features/calendar/google-calendars.js';
import { registerCalendarJobs } from './features/calendar/notifications.js';
import { registerDashboardJobs } from './features/dashboard/notifications.js';
import { registerOpportunityJobs } from './features/opportunities/jobs.js';
import { registerRetentionJob } from './features/statistics/jobs.js';
import { registerTopicJobs } from './features/topics/jobs.js';
import { registerUserJobs } from './features/users/unused-accounts.js';
import { registerVotingJobs } from './features/voting/jobs.js';
import { openPlannedVotes } from './features/voting/planned-opening.js';
import { RehearsalHost } from './rehearsal/host.js';
import type { AppDeps } from './types.js';

async function main(): Promise<void> {
  const env = parseEnv();
  assertSafeProductionConfig(env);

  const logger = createLogger(env.LOG_LEVEL);
  const prismaHandle = createPrismaHandle(env.DATABASE_URL);
  await ensureDefaults(prismaHandle.prisma, {
    name: env.ORGANISATION_NAME,
    contactEmail: env.CONTACT_EMAIL,
  });
  const storage = new LocalStorageAdapter(env.STORAGE_LOCAL_DIR);
  const mailTransport = new SmtpMailTransport(env);
  const mail = new MailService(prismaHandle.prisma, mailTransport, env, logger);
  const realtime = new RealtimeHub();
  const jobs =
    env.JOBS_ENABLED === 'true'
      ? new PgBossJobQueue(env.DATABASE_URL, mail, logger)
      : new InMemoryJobQueue();
  const casProvider = new CasProvider({
    casUrl: env.CAS_URL,
    validatePath: env.CAS_VALIDATE_PATH,
  });
  const devProvider = isDevAuthEnabled(env) ? new DevProvider(env) : null;
  const badges = new BadgeAwarder(prismaHandle.prisma, logger);
  const push = new PushSender(prismaHandle.prisma, env, logger);
  const notifier = new Notifier(prismaHandle.prisma, realtime, push, logger);
  const statistics = new StatisticsRecorder(prismaHandle.prisma, env.STATS_HMAC_SECRET, logger);

  const { prisma } = prismaHandle;
  const rehearsal = new RehearsalHost(
    { env, logger, prisma, casProvider },
    createApp,
    openPlannedVotes,
  );

  await jobs.start();

  const deps: AppDeps = {
    env,
    logger,
    prisma: prismaHandle.prisma,
    storage,
    mail,
    realtime,
    jobs,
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
  await registerAgendaJobs(deps);
  await registerTopicJobs(deps);
  await registerOpportunityJobs(deps);
  await registerDashboardJobs(deps);
  await registerCalendarJobs(deps);
  await registerGoogleCalendarJob(deps);
  await registerRetentionJob(deps);
  await registerVotingJobs(deps);
  await registerUserJobs(deps);

  // The real app has to start, whatever is wrong with the practice GA
  await rehearsal
    .resume()
    .catch((err) => logger.error({ err }, 'Could not resume the practice GA'));

  const { app } = createApp(deps);

  const server = serve(
    {
      fetch: app.fetch,
      hostname: env.HOST,
      port: env.PORT,
    },
    (info) => {
      logger.info(
        { host: info.address, port: info.port, env: env.NODE_ENV },
        'GA app API server listening',
      );
    },
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    const forceExit = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    server.close();
    realtime.closeAll();
    await jobs.stop().catch((err) => logger.error({ err }, 'Error stopping job queue'));
    await rehearsal.closeRunning().catch((err) => logger.error({ err }, 'Error closing rehearsal'));
    await prismaHandle.disconnect().catch((err) => logger.error({ err }, 'Error closing DB'));
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
