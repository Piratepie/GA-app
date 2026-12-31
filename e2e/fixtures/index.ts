import { test as base, expect } from '@playwright/test';
import { ApiClient } from './api-client.js';
import { createAuthenticatedClient } from './cas.js';
import { DbSecrecyInspector } from './db-secrecy.js';
import { MailpitClient } from './mailpit.js';
import type { PersonaKey } from './personas.js';
import { PERSONAS } from './personas.js';

export interface E2EFixtures {
  anonClient: ApiClient;
  adminClient: ApiClient;
  clientAs: (personaKey: PersonaKey, method?: 'dev' | 'cas') => Promise<ApiClient>;
  mailpit: MailpitClient;
  dbSecrecy: DbSecrecyInspector;
}

export const test = base.extend<E2EFixtures>({
  anonClient: async ({ baseURL: _baseUrl }, use) => {
    const client = await ApiClient.create();
    try {
      await use(client);
    } finally {
      await client.dispose();
    }
  },

  adminClient: async ({ baseURL: _baseUrl }, use) => {
    const client = await createAuthenticatedClient(PERSONAS.admin.id, 'dev');
    try {
      await use(client);
    } finally {
      await client.dispose();
    }
  },

  clientAs: async ({ baseURL: _baseUrl }, use) => {
    const created: ApiClient[] = [];
    const factory = async (
      personaKey: PersonaKey,
      method: 'dev' | 'cas' = 'dev',
    ): Promise<ApiClient> => {
      const client = await createAuthenticatedClient(PERSONAS[personaKey].id, method);
      created.push(client);
      return client;
    };
    try {
      await use(factory);
    } finally {
      for (const client of created) {
        await client.dispose();
      }
    }
  },

  mailpit: async ({ baseURL: _baseUrl }, use) => {
    await use(new MailpitClient());
  },

  dbSecrecy: async ({ baseURL: _baseUrl }, use) => {
    const inspector = new DbSecrecyInspector();
    try {
      await use(inspector);
    } finally {
      await inspector.close();
    }
  },
});

export { assertWcagAA } from './a11y.js';
export { chooseInRow } from './actions.js';
export type { ApiErrorBody, ApiResult, BinaryResult } from './api-client.js';
export { ApiClient, assertCanonicalError } from './api-client.js';
export type { AuthUserDto, CasLoginResult } from './cas.js';
export {
  createAuthenticatedClient,
  issueFakeCasTicket,
  loginApiViaCas,
  loginApiViaDev,
  loginAs,
  loginViaCasUI,
  signOut,
} from './cas.js';
export { DbSecrecyInspector } from './db-secrecy.js';
export type {
  CategoryDto,
  GaEventDto,
  OpportunityDto,
  TopicDto,
  VotingBallotDto,
  VotingOptionDto,
  VotingSessionDto,
  VotingTicketDto,
} from './domain-helpers.js';
export {
  ALL_CATEGORY_COLORS,
  ALL_EMAIL_TEMPLATE_KEYS,
  ALL_USER_ROLES,
  BUILT_IN_BADGE_SPECS,
  createCategory,
  createEvent,
  createOpportunity,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  futureIso,
  pastIso,
  readCheckInCode,
} from './domain-helpers.js';
export { e2eEnv } from './env.js';
export type { AdminConfigurationDto, MajorityDto } from './isolation.js';
export {
  AT_LEAST_TWO_THIRDS,
  getAdminConfig,
  MANAGER_ROLES,
  patchConfig,
  setRoleMember,
  uniqueRunId,
  withConfigBackup,
  withMajority,
  withTemplateBackup,
} from './isolation.js';
export { MailpitClient } from './mailpit.js';
export {
  createJpegBuffer,
  createPdfBuffer,
  createPngBuffer,
  createWebpBuffer,
  parseImageDimensions,
} from './media.js';
export { attachZeroThirdPartyGuard } from './network-guard.js';
export type { Persona, PersonaKey } from './personas.js';
export { PERSONAS, SEEDED_PERSONA_IDS } from './personas.js';
export type { SseFrame } from './sse.js';
export { SseClient } from './sse.js';
export type { ParsedWorkbook, VoterRollRow } from './xlsx.js';
export { buildVoterRollCsv, buildVoterRollXlsx, parseXlsxBuffer } from './xlsx.js';
export { expect };
