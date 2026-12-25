import { e2eEnv } from './env.js';

export interface Persona {
  readonly id: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly sectionCode: string;
  readonly section: string;
  readonly country: string;
  readonly roles: readonly string[];
  readonly expectedAppRoles: readonly string[];
}

const ADMIN: Persona = {
  id: e2eEnv.bootstrapAdmin,
  email: 'admin@esn.org',
  firstName: 'Ada',
  lastName: 'Admin',
  sectionCode: 'BE-BRUS-INT',
  section: 'ESN International',
  country: 'Belgium',
  roles: ['international.cnradmin'],
  expectedAppRoles: ['INTERNATIONAL_GA_CT', 'INTERNATIONAL_LEVEL'],
};

const DASHBOARD_MGR: Persona = {
  id: 'dashboard_mgr',
  email: 'dashboard@esn.nl',
  firstName: 'Daan',
  lastName: 'Dashboard',
  sectionCode: 'NL-AMST-ESN',
  section: 'ESN Amsterdam',
  country: 'Netherlands',
  roles: ['national.regularboardmember'],
  expectedAppRoles: ['NATIONAL_BOARD', 'NATIONAL_LEVEL'],
};

const OPP_MGR: Persona = {
  id: 'opp_mgr',
  email: 'opportunities@esn.it',
  firstName: 'Olivia',
  lastName: 'Opportunities',
  sectionCode: 'IT-MILA-ESN',
  section: 'ESN Milano',
  country: 'Italy',
  roles: ['international.officestaff'],
  expectedAppRoles: ['INTERNATIONAL_SECRETARIAT', 'INTERNATIONAL_LEVEL'],
};

const SCRUTINEER: Persona = {
  id: 'scrutineer',
  email: 'scrutineer@esn.nl',
  firstName: 'Sam',
  lastName: 'Scrutineer',
  sectionCode: 'NL-UTRE-ESN',
  section: 'ESN Utrecht',
  country: 'Netherlands',
  roles: ['international.itcom', 'national.regularboardmember'],
  expectedAppRoles: ['INTERNATIONAL_LEVEL', 'NATIONAL_BOARD', 'NATIONAL_LEVEL'],
};

const DELEGATE_NL: Persona = {
  id: 'delegate_nl',
  email: 'delegate.nl@esn.nl',
  firstName: 'Nora',
  lastName: 'Delegate',
  sectionCode: 'NL-LEID-ESN',
  section: 'ESN Leiden',
  country: 'Netherlands',
  roles: ['local.regularboardmember'],
  expectedAppRoles: ['LOCAL_BOARD', 'LOCAL_LEVEL'],
};

const DELEGATE_IT: Persona = {
  id: 'delegate_it',
  email: 'delegate.it@esn.it',
  firstName: 'Marco',
  lastName: 'Delegate',
  sectionCode: 'IT-ROMA-ESN',
  section: 'ESN Roma',
  country: 'Italy',
  roles: ['local.regularboardmember'],
  expectedAppRoles: ['LOCAL_BOARD', 'LOCAL_LEVEL'],
};

const BANNED_USER: Persona = {
  id: 'banned_user',
  email: 'banned@esn.es',
  firstName: 'Bram',
  lastName: 'Banned',
  sectionCode: 'ES-MADR-ESN',
  section: 'ESN Madrid',
  country: 'Spain',
  roles: ['local.member'],
  expectedAppRoles: ['LOCAL_LEVEL'],
};

const RESTRICTED_USER: Persona = {
  id: 'restricted_user',
  email: 'restricted@esn.de',
  firstName: 'Rolf',
  lastName: 'Restricted',
  sectionCode: 'DE-BERL-ESN',
  section: 'ESN Berlin',
  country: 'Germany',
  roles: ['local.regularboardmember'],
  expectedAppRoles: ['LOCAL_BOARD', 'LOCAL_LEVEL'],
};

/** Administrator only because of the role in ESN Accounts. */
const GA_SECRETARY: Persona = {
  id: 'ga_secretary',
  email: 'secretary@esn.org',
  firstName: 'Gemma',
  lastName: 'Secretary',
  sectionCode: 'BE-BRUS-INT',
  section: 'ESN International',
  country: 'Belgium',
  roles: ['international.cnrsecretary'],
  expectedAppRoles: ['INTERNATIONAL_GA_CT', 'INTERNATIONAL_LEVEL'],
};

const BOARD_MEMBER: Persona = {
  id: 'board_member',
  email: 'board@esn.org',
  firstName: 'Ivo',
  lastName: 'International',
  sectionCode: 'BE-BRUS-INT',
  section: 'ESN International',
  country: 'Belgium',
  roles: ['international.president'],
  expectedAppRoles: ['INTERNATIONAL_BOARD', 'INTERNATIONAL_LEVEL'],
};

const PROXY_ES: Persona = {
  id: 'proxy_es',
  email: 'proxy@esn.es',
  firstName: 'Paula',
  lastName: 'Proxy',
  sectionCode: 'ES-VALE-ESN',
  section: 'ESN Valencia',
  country: 'Spain',
  roles: ['national.regularboardmember'],
  expectedAppRoles: ['NATIONAL_BOARD', 'NATIONAL_LEVEL'],
};

const REP_ES: Persona = {
  id: 'rep_es',
  email: 'representative@esn.es',
  firstName: 'Sergio',
  lastName: 'Representative',
  sectionCode: 'ES-SEVI-ESN',
  section: 'ESN Sevilla',
  country: 'Spain',
  roles: ['national.regularboardmember'],
  expectedAppRoles: ['NATIONAL_BOARD', 'NATIONAL_LEVEL'],
};

export const PERSONAS = {
  // Seeded & Fake CAS users
  admin: ADMIN,
  dashboardMgr: DASHBOARD_MGR,
  oppMgr: OPP_MGR,
  scrutineer: SCRUTINEER,
  delegateNL: DELEGATE_NL,
  delegateIT: DELEGATE_IT,
  bannedUser: BANNED_USER,
  restrictedUser: RESTRICTED_USER,

  gaSecretary: GA_SECRETARY,
  boardMember: BOARD_MEMBER,

  // Two people of one country: the first votes, also for the countries that gave a proxy
  proxyES: PROXY_ES,
  repES: REP_ES,

  // Semantic aliases mapped cleanly to the real seeded/Fake CAS users
  dashMgr: DASHBOARD_MGR,
  foreignUser: RESTRICTED_USER,
  delegateDE: RESTRICTED_USER,
  scrutineer2: DELEGATE_IT,
  addlOppMgr: DELEGATE_IT,
  candidate: DELEGATE_NL,
  banTarget: DELEGATE_IT,
  badgeFresh: RESTRICTED_USER,
  customRoleUser: DELEGATE_NL,
  admin2: SCRUTINEER,
  memberA: DELEGATE_NL,
  memberB: DELEGATE_IT,
  memberC: RESTRICTED_USER,
} as const satisfies Record<string, Persona>;

export type PersonaKey = keyof typeof PERSONAS;

export const SEEDED_PERSONA_IDS = [
  'admin',
  'dashboard_mgr',
  'opp_mgr',
  'scrutineer',
  'delegate_nl',
  'delegate_it',
  'banned_user',
  'restricted_user',
  'voter_nl',
  'rep_nl',
  'voter_it',
  'ga_secretary',
  'board_member',
  'rep_it',
  'proxy_es',
  'rep_es',
  'voter_de',
  'rep_de',
  'voter_fr',
  'voter_pl',
] as const;
