import type { TopicsFixtures } from './topics-fixtures.js';
import type { VotingFixtures } from './voting-fixtures.js';

export type ActorKey = 'anon' | 'member' | 'banned' | 'dashMgr' | 'oppMgr' | 'admin';

export interface MatrixRequest {
  method: string;
  path: string;
  body?: string | FormData;
  headers?: Record<string, string>;
}

export interface FixtureIds {
  categoryId: string;
  eventId: string;
  imageId: string;
  privateAttachmentId: string;
  pngBuffer: Buffer;
  /** Created on first use, because most routes do not need them. */
  voting: () => Promise<VotingFixtures>;
  topics: () => Promise<TopicsFixtures>;
}

export interface MatrixEntry {
  routeKey: string;
  buildRequest: (ctx: FixtureIds) => Promise<MatrixRequest>;
  expected: Record<ActorKey, number[]>;
}

export const jsonRequest = (method: string, path: string, body: unknown): MatrixRequest => ({
  method,
  path,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const everyone = (status: number): MatrixEntry['expected'] => ({
  anon: [status],
  member: [status],
  banned: [status],
  dashMgr: [status],
  oppMgr: [status],
  admin: [status],
});

export const signedIn = (status: number): MatrixEntry['expected'] => ({
  ...everyone(status),
  anon: [401],
});

export const adminOnly = (status: number): MatrixEntry['expected'] => ({
  ...signedIn(403),
  admin: [status],
});
