import type { Logger } from 'pino';
import type { CasProvider } from './core/auth/cas-provider.js';
import type { DevProvider } from './core/auth/dev-provider.js';
import type { BadgeAwarder } from './core/badges/awarder.js';
import type { JobQueue } from './core/jobs/queue.js';
import type { MailService } from './core/mail/service.js';
import type { CurrentUser } from './core/permissions/effective.js';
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
  casProvider: CasProvider;
  devProvider: DevProvider | null;
  badges: BadgeAwarder;
  statistics: StatisticsRecorder;
  /** Runs the practice GA. Null inside the practice GA itself. */
  rehearsal: RehearsalControls | null;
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
