import type { RehearsalStatusDto } from '@ga-app/shared';

/** What the rest of the app can do with the practice GA. */
export interface RehearsalControls {
  status(): RehearsalStatusDto;
  /** Starts a new practice GA. One that is still running is thrown away. */
  start(): Promise<RehearsalStatusDto>;
  stop(): Promise<void>;
  /** Passes a request for /rehearsal/api/... on to the practice GA. */
  handle(request: Request, connection: unknown): Promise<Response>;
}
