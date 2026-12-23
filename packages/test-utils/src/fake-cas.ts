import type http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FAKE_CAS_MODULE_PATH = path.resolve(__dirname, '..', '..', '..', 'fake-cas', 'server.mjs');

export interface FakeCasUser {
  username: string;
  email: string;
  sc: string;
  first: string;
  last: string;
  roles: string[];
  /** Only for the OAuth login, which names roles differently. */
  groups?: Record<string, string>;
  /** Only for the OAuth login: the ID of this person, by default derived from the username. */
  sub?: string;
  emailVerified?: boolean;
  section: string;
  country: string;
  picture: string;
}

export interface StartedFakeCas {
  url: string;
  users: FakeCasUser[];
  oauth: { url: string; clientId: string; clientSecret: string };
  issueTicket: (username: string, serviceUrl: string) => string | null;
  stop: () => Promise<void>;
}

interface FakeCasModule {
  OAUTH_CLIENT_ID: string;
  OAUTH_CLIENT_SECRET: string;
  DEFAULT_USERS: FakeCasUser[];
  createFakeCasServer: (users?: FakeCasUser[]) => {
    server: http.Server;
    issueTicket: (username: string, serviceUrl: string) => string | null;
    users: FakeCasUser[];
  };
}

export async function startInProcessFakeCas(users?: FakeCasUser[]): Promise<StartedFakeCas> {
  const mod = (await import(pathToFileURL(FAKE_CAS_MODULE_PATH).href)) as FakeCasModule;
  const {
    server,
    issueTicket,
    users: activeUsers,
  } = mod.createFakeCasServer(users ?? mod.DEFAULT_USERS);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind fake-cas ephemeral port');
  }

  const url = `http://127.0.0.1:${addr.port}`;

  return {
    url,
    users: activeUsers,
    oauth: {
      url: `${url}/oauth`,
      clientId: mod.OAUTH_CLIENT_ID,
      clientSecret: mod.OAUTH_CLIENT_SECRET,
    },
    issueTicket,
    stop: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}

export async function getCasCallbackTicket(
  casBaseUrl: string,
  serviceUrl: string,
  username: string,
): Promise<string> {
  const loginUrl = new URL('/login', casBaseUrl);
  loginUrl.searchParams.set('service', serviceUrl);
  loginUrl.searchParams.set('user', username);

  const response = await fetch(loginUrl, { redirect: 'manual' });
  const location = response.headers.get('location');
  if (response.status !== 302 || !location) {
    throw new Error(`Expected 302 redirect from fake-cas, got ${response.status}`);
  }
  const ticket = new URL(location).searchParams.get('ticket');
  if (!ticket) {
    throw new Error(`No ticket query param in redirect location: ${location}`);
  }
  return ticket;
}
