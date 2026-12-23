import type { Logger } from 'pino';
import type { ActivityLog } from './core/activity/log.js';
import type { CasProvider } from './core/auth/cas-provider.js';
import type { DevProvider } from './core/auth/dev-provider.js';
import type { OAuthProvider } from './core/auth/oauth-provider.js';
import type { BadgeAwarder } from './core/badges/awarder.js';
import type { JobQueue } from './core/jobs/queue.js';
import type { MailService } from './core/mail/service.js';
import type { Notifier } from './core/notifications/notifier.js';
import type { CurrentUser } from './core/permissions/effective.js';
import type { PushSender } from './core/push/sender.js';
import type { RealtimeHub } from './core/realtime/hub.js';
import type { StatisticsRecorder } from './core/statistics/recorder.js';
import type { StorageAdapter } from './core/storage/adapter.js';
import type { Env } from './env.js';
import type { PrismaClient, Session } from './generated/prisma/client.js';
import type { RehearsalControls } from './rehearsal/controls.js';

export interface AppDeps {
  env: Env;
  logger: Logger;
  prisma: PrismaClient;
  storage: StorageAdapter;
  mail: MailService;
  realtime: RealtimeHub;
  jobs: JobQueue;
  notifier: Notifier;
  push: PushSender;
  casProvider: CasProvider;
  /** Null when no client ID and secret are filled in. */
  oauthProvider: OAuthProvider | null;
  devProvider: DevProvider | null;
  badges: BadgeAwarder;
  statistics: StatisticsRecorder;
  /** Runs the practice GA. Null inside the practice GA itself. */
  rehearsal: RehearsalControls | null;
  activity: ActivityLog;
}

export interface AppVariables {
  reqId: string;
  user: CurrentUser | null;
  session: Session | null;
  guestTicketId: string | null;
  deps: AppDeps;
}

export type AppEnv = {
  Variables: AppVariables;
};
