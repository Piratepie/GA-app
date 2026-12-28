export const USER_ROLES = [
  'INTERNATIONAL_BOARD',
  'INTERNATIONAL_SECRETARIAT',
  'INTERNATIONAL_GA_CT',
  'INTERNATIONAL_AB',
  'INTERNATIONAL_AC',
  'INTERNATIONAL_LEVEL',
  'NATIONAL_BOARD',
  'NATIONAL_LEVEL',
  'LOCAL_BOARD',
  'LOCAL_LEVEL',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export type RoleMapping = Record<UserRole, string[]>;

/**
 * The names that ESN Accounts uses. The older login (CAS) writes them with dots, the newer one (OAuth)
 * with a colon, such as `NL:country-president` for a country and `NL-AMST-ESN:section-president` for
 * a section.
 */
export const ESN_DEFAULT_ROLE_MAP: RoleMapping = {
  INTERNATIONAL_BOARD: [
    'international.president',
    'international.vpgovernance',
    'international.vpdevelopment',
    'international.treasurer',
    'international.webprojectadministrator',
    'international.externalrelations',
    'int:international-president',
    'int:international-vp_governance',
    'int:international-vp_development',
    'int:international-treasurer',
    'int:international-wpa',
    'int:international-communication',
  ],
  INTERNATIONAL_SECRETARIAT: ['international.officestaff', 'int:international-staff'],
  INTERNATIONAL_GA_CT: [
    'international.cnrsecretary',
    'international.agmchair',
    'international.cnradmin',
    'body:ga-secretary',
    'body:ga-chair',
    'body:ga-administrator',
  ],
  INTERNATIONAL_AB: ['international.ab.*', 'body:ab', 'body:ab-*'],
  INTERNATIONAL_AC: ['international.ac.*', 'body:ac', 'body:ac-*'],
  INTERNATIONAL_LEVEL: [
    'international.*',
    'int:*',
    'body:ga-*',
    'body:ab-*',
    'body:ac-*',
    'committee:*',
    'team:*',
  ],
  NATIONAL_BOARD: ['national.regularboardmember', '*:country-regular_board_member'],
  NATIONAL_LEVEL: ['national.*', '*:country-*'],
  LOCAL_BOARD: ['local.regularboardmember', '*:section-regular_board_member'],
  LOCAL_LEVEL: ['local.*', '*:section-*'],
};

export const CATEGORY_COLORS = [
  'ESNcyan',
  'ESNdarkBlue',
  'ESNorange',
  'ESNpink',
  'ESNgreen',
  'medium',
  'light',
  'dark',
  'white',
] as const;

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const MODULE_KEYS = [
  'dashboard',
  'agenda',
  'proposals',
  'topics',
  'live',
  'opportunities',
  'voting',
  'badges',
  'profile',
  'configurations',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export const EMAIL_TEMPLATE_KEYS = [
  'notify-new-question',
  'notify-new-answer',
  'notify-application-approved',
  'notify-application-rejected',
  'notify-voting-open',
  'notify-new-communication',
  'notify-upcoming-deadline',
  'notify-guest-voting-code',
  'notify-proposal-reviewed',
  'notify-delegation-reviewed',
  'notify-proxy-asked',
  'notify-data-deletion',
  'notify-account-removal',
] as const;

export type EmailTemplateKey = (typeof EMAIL_TEMPLATE_KEYS)[number];

export const EMAIL_TEMPLATE_KEY_TO_PRISMA = {
  'notify-new-question': 'NOTIFY_NEW_QUESTION',
  'notify-new-answer': 'NOTIFY_NEW_ANSWER',
  'notify-application-approved': 'NOTIFY_APPLICATION_APPROVED',
  'notify-application-rejected': 'NOTIFY_APPLICATION_REJECTED',
  'notify-voting-open': 'NOTIFY_VOTING_OPEN',
  'notify-new-communication': 'NOTIFY_NEW_COMMUNICATION',
  'notify-upcoming-deadline': 'NOTIFY_UPCOMING_DEADLINE',
  'notify-guest-voting-code': 'NOTIFY_GUEST_VOTING_CODE',
  'notify-proposal-reviewed': 'NOTIFY_PROPOSAL_REVIEWED',
  'notify-delegation-reviewed': 'NOTIFY_DELEGATION_REVIEWED',
  'notify-proxy-asked': 'NOTIFY_PROXY_ASKED',
  'notify-data-deletion': 'NOTIFY_DATA_DELETION',
  'notify-account-removal': 'NOTIFY_ACCOUNT_REMOVAL',
} as const satisfies Record<EmailTemplateKey, string>;

export type PrismaEmailTemplateKey = (typeof EMAIL_TEMPLATE_KEY_TO_PRISMA)[EmailTemplateKey];

export const PRISMA_TO_EMAIL_TEMPLATE_KEY = {
  NOTIFY_NEW_QUESTION: 'notify-new-question',
  NOTIFY_NEW_ANSWER: 'notify-new-answer',
  NOTIFY_APPLICATION_APPROVED: 'notify-application-approved',
  NOTIFY_APPLICATION_REJECTED: 'notify-application-rejected',
  NOTIFY_VOTING_OPEN: 'notify-voting-open',
  NOTIFY_NEW_COMMUNICATION: 'notify-new-communication',
  NOTIFY_UPCOMING_DEADLINE: 'notify-upcoming-deadline',
  NOTIFY_GUEST_VOTING_CODE: 'notify-guest-voting-code',
  NOTIFY_PROPOSAL_REVIEWED: 'notify-proposal-reviewed',
  NOTIFY_DELEGATION_REVIEWED: 'notify-delegation-reviewed',
  NOTIFY_PROXY_ASKED: 'notify-proxy-asked',
  NOTIFY_DATA_DELETION: 'notify-data-deletion',
  NOTIFY_ACCOUNT_REMOVAL: 'notify-account-removal',
} as const satisfies Record<PrismaEmailTemplateKey, EmailTemplateKey>;

export interface EmailTemplateMeta {
  key: EmailTemplateKey;
  title: string;
  description: string;
  variables: readonly string[];
}

export const EMAIL_TEMPLATE_METADATA: Record<EmailTemplateKey, EmailTemplateMeta> = {
  'notify-new-question': {
    key: 'notify-new-question',
    title: 'New Q&A Question',
    description: 'Sent to topic subjects when a delegate posts a new question.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-new-answer': {
    key: 'notify-new-answer',
    title: 'New Q&A Answer',
    description: 'Sent to the question author when a subject or admin posts an answer.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-application-approved': {
    key: 'notify-application-approved',
    title: 'Application Approved',
    description: 'Sent to an applicant when their opportunity application is approved.',
    variables: ['user', 'title', 'url', 'message'],
  },
  'notify-application-rejected': {
    key: 'notify-application-rejected',
    title: 'Application Rejected',
    description: 'Sent to an applicant when their opportunity application is rejected.',
    variables: ['user', 'title', 'url', 'message'],
  },
  'notify-voting-open': {
    key: 'notify-voting-open',
    title: 'Voting Session Open',
    description: 'Optional plain notice (no personal link) sent when a voting session starts.',
    variables: ['user', 'title', 'url'],
  },
  'notify-new-communication': {
    key: 'notify-new-communication',
    title: 'New Communication',
    description: 'Optional notification sent when a dashboard communication is published.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-upcoming-deadline': {
    key: 'notify-upcoming-deadline',
    title: 'Upcoming Deadline Reminder',
    description: 'Scheduled reminder sent before a dashboard deadline.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-guest-voting-code': {
    key: 'notify-guest-voting-code',
    title: 'Guest One-Time Voting Code',
    description: 'Optional email delivering a one-time guest code link to a non-ESN voter.',
    variables: ['user', 'title', 'url'],
  },
  'notify-proposal-reviewed': {
    key: 'notify-proposal-reviewed',
    title: 'Proposal Reviewed',
    description: 'Sent to the submitter when a proposal is published or has to be changed.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-account-removal': {
    key: 'notify-account-removal',
    title: 'Unused Account Will Be Removed',
    description:
      'Sent to a member who has not signed in for a long time, 30 days before their account is removed.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-data-deletion': {
    key: 'notify-data-deletion',
    title: 'Old Data Will Be Deleted',
    description:
      'Sent to administrators 30 days before the app deletes old personal data for the first time, with the date and what goes.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-delegation-reviewed': {
    key: 'notify-delegation-reviewed',
    title: 'Registration of Delegates Checked',
    description:
      'Sent to the submitter when the GA team confirms a registration or sends it back, and when the holder of a proxy answers.',
    variables: ['user', 'title', 'detail', 'url'],
  },
  'notify-proxy-asked': {
    key: 'notify-proxy-asked',
    title: 'Proxy to Accept',
    description: 'Sent to who gets a proxy, because it only counts after they accept it.',
    variables: ['user', 'title', 'detail', 'url'],
  },
};

/**
 * The badges the app gives by itself. `goal` is how often somebody has to do it; administrators can
 * change it when the default is more than one. How it is counted is in `core/badges/counters.ts` of
 * the API, and what members read about it under `badges.rules` in the translation file.
 *
 * Never add a badge here that gives away what is private: who voted in a secret vote, who wrote an
 * anonymous message or who applied for something.
 */
export const AUTOMATIC_BADGES = {
  PRESENT: { module: 'voting', goal: 1 },
  NEWCOMER: { module: 'topics', goal: 1 },
  LOVE_GIVER: { module: 'topics', goal: 15 },
  CHEERGIVER: { module: 'topics', goal: 15 },
  FIRST_QUESTION: { module: 'topics', goal: 1 },
  FIRST_DANCE: { module: 'topics', goal: 1 },
  QUESTIONS_MASTER: { module: 'topics', goal: 10 },
  CROWD_FAVOURITE: { module: 'topics', goal: 10 },
  RISING_STAR: { module: 'topics', goal: 1 },
  KNOW_IT_ALL: { module: 'topics', goal: 10 },
  STANDING_OVATION: { module: 'topics', goal: 10 },
  FIRST_SPEECH: { module: 'agenda', goal: 1 },
  MIC_CATCHER: { module: 'agenda', goal: 5 },
  LAWMAKER: { module: 'proposals', goal: 1 },
  CHANGE_MAKER: { module: 'proposals', goal: 1 },
  // For the teams that run the assembly, see TEAM_BADGE_IDS
  CHAIRING_TEAM: { module: 'badges', goal: 1 },
  GA_CHAIR: { module: 'badges', goal: 1 },
  GA_ADMINISTRATOR: { module: 'badges', goal: 1 },
  GA_SECRETARY: { module: 'badges', goal: 1 },
  INTERNATIONAL_BOARD: { module: 'badges', goal: 1 },
  AUDIT_COMMISSION: { module: 'badges', goal: 1 },
  ARBITRATION_BOARD: { module: 'badges', goal: 1 },
  ORGANISING_COMMITTEE: { module: 'badges', goal: 1 },
  SCRUTINEER: { module: 'voting', goal: 1 },
  MASTER_COUNTER: { module: 'voting', goal: 10 },
} as const satisfies Record<string, { module: ModuleKey; goal: number }>;

export type AutomaticBadgeId = keyof typeof AUTOMATIC_BADGES;

export const AUTOMATIC_BADGE_IDS = Object.keys(AUTOMATIC_BADGES) as AutomaticBadgeId[];

/** Given at login or when an administrator adds somebody to the team. */
export const MEMBERSHIP_BADGE_IDS = [
  'CHAIRING_TEAM',
  'GA_CHAIR',
  'GA_ADMINISTRATOR',
  'GA_SECRETARY',
  'INTERNATIONAL_BOARD',
  'AUDIT_COMMISSION',
  'ARBITRATION_BOARD',
  'ORGANISING_COMMITTEE',
  'SCRUTINEER',
] as const satisfies readonly AutomaticBadgeId[];

/** Shown apart from the others, because most members cannot earn them. */
export const TEAM_BADGE_IDS: readonly AutomaticBadgeId[] = [
  ...MEMBERSHIP_BADGE_IDS,
  'MASTER_COUNTER',
];

export function isAutomaticBadgeId(id: string): id is AutomaticBadgeId {
  return Object.hasOwn(AUTOMATIC_BADGES, id);
}

/** "First question" would make no sense with a goal of five. */
export function hasAdjustableGoal(id: AutomaticBadgeId): boolean {
  return AUTOMATIC_BADGES[id].goal > 1;
}

export interface BuiltInBadgeDefinition {
  id: string;
  name: string;
  description: string;
}

export const BUILT_IN_BADGES: readonly BuiltInBadgeDefinition[] = [
  {
    id: 'RISING_STAR',
    name: 'Rising Star',
    description: "You're the bright future of our Network. Congrats, candidate!",
  },
  {
    id: 'FIRST_QUESTION',
    name: 'First question',
    description: 'Congrats for starting your way into the app!',
  },
  {
    id: 'QUESTIONS_MASTER',
    name: 'Question Master',
    description:
      'This is the way! Asking lots of healthy questions help the Network grow stronger.',
  },
  {
    id: 'FIRST_DANCE',
    name: 'First dance',
    description:
      'You are paving the way for others and have no shame in being the first to intervene. We like you!',
  },
  {
    id: 'NEWCOMER',
    name: 'Newcomer',
    description: "You're finally acclimating to the tool. We are happy about it!",
  },
  {
    id: 'LOVE_GIVER',
    name: 'The Love Giver',
    description: "You're a true supporter! Continue smashing that upvote button!",
  },
  {
    id: 'CHEERGIVER',
    name: 'Cheergiver',
    description: 'The appreciation round is your arena! As loud as you can be.',
  },
  {
    id: 'PRESENT',
    name: 'Present!',
    description: 'You were there when it counted. An assembly is nothing without its people.',
  },
  {
    id: 'CROWD_FAVOURITE',
    name: 'Crowd favourite',
    description: 'You asked what everybody was wondering about. The room is behind you!',
  },
  {
    id: 'STANDING_OVATION',
    name: 'Standing ovation',
    description: 'What an answer! We can still hear the applause.',
  },
  {
    id: 'FIRST_SPEECH',
    name: 'You have the floor',
    description: 'Speaking up in front of a full plenary takes courage. Well done!',
  },
  {
    id: 'LAWMAKER',
    name: 'Lawmaker',
    description: 'You put it in writing. Your idea is now up to the assembly.',
  },
  {
    id: 'CHANGE_MAKER',
    name: 'Change maker',
    description: 'The assembly said yes! ESN is a little different because of you.',
  },
  {
    id: 'CHAIRING_TEAM',
    name: 'Plenary Captain',
    description:
      'You keep the whole assembly on course, from the first roll call to the last vote.',
  },
  {
    id: 'GA_CHAIR',
    name: 'Keeper of the Gavel',
    description:
      'When you speak, the plenary listens. When you do not, somebody has the floor thanks to you.',
  },
  {
    id: 'GA_ADMINISTRATOR',
    name: 'Walking Rulebook',
    description: 'You know which article it is before anybody has finished the question.',
  },
  {
    id: 'GA_SECRETARY',
    name: 'Memory of the GA',
    description: 'If it is not in your minutes, it did not happen.',
  },
  {
    id: 'INTERNATIONAL_BOARD',
    name: 'All on Board',
    description: 'You carry the Network, and answer for it in front of the whole assembly.',
  },
  {
    id: 'AUDIT_COMMISSION',
    name: 'Eagle Eye',
    description: 'No receipt, report or procedure escapes you. The Network is better for it.',
  },
  {
    id: 'ARBITRATION_BOARD',
    name: 'Voice of Reason',
    description: 'You listen to both sides and find the way forward when nobody else can.',
  },
  {
    id: 'ORGANISING_COMMITTEE',
    name: 'Home of the GA',
    description:
      'Beds, meals, microphones and very little sleep. Without you there is no assembly.',
  },
  {
    id: 'SCRUTINEER',
    name: 'Every Vote Counts',
    description: 'You check the count, so that everybody can trust the result.',
  },
  {
    id: 'MASTER_COUNTER',
    name: 'Human Calculator',
    description: 'Vote after vote, and the numbers still add up. Impressive!',
  },
  {
    id: 'CHAIRING_WIZARD',
    name: 'Chairing Wizard',
    description:
      'You know how it feels to be on the other side of the desk. Be sure to stand up from time to time!',
  },
  {
    id: 'ENERGY_DRIVER',
    name: 'Energy Driver',
    description: 'You are like a magnet: people float around your endless energy: on fire!',
  },
  {
    id: 'FABULOUS_SCRIBE',
    name: 'Fabulous Scribe',
    description: 'Your pen work is helping the Network be better. You should be proud!',
  },
  {
    id: 'JOKER',
    name: 'Joker',
    description: 'The sovereign of the spam chats. The memes master. The jokes authority.',
  },
  {
    id: 'KNOW_IT_ALL',
    name: 'Know-It-All Streak',
    description: 'Soooo many questions, but you saw it through. Amazing job!',
  },
  {
    id: 'MIC_CATCHER',
    name: 'Mic catcher',
    description:
      "The boogeyperson of the Speakers List and the GA Administrator's worst nightmare.",
  },
  {
    id: 'ONLOOKER',
    name: 'Onlooker',
    description: 'Nothing escapes your sight! Thanks for sharing your superpower with us.',
  },
  {
    id: 'PLENARIES_RUNNER',
    name: 'Plenaries Runner',
    description: 'Such legwork: how many calories did you burn? Thank you!',
  },
  {
    id: 'POKEMON_HUNTER',
    name: 'Pokemon Hunter',
    description: "You did catch'em all! Every candidates knows you now.",
  },
  {
    id: 'RAPID_ROCKET_SPEAKER',
    name: 'Rapid rocket speaker',
    description: 'Faster than the speed of sound. Eminem is that you?',
  },
  {
    id: 'SHOW_MAKER',
    name: 'Show maker',
    description: "If there's some fuss, you're around. Drama is your bread and butter.",
  },
  {
    id: 'SPECTATOR',
    name: 'Spectator',
    description:
      "Maybe you're not in the centre of the action, but damn, such a spectator. Enjoy, my friend!",
  },
] as const;

export const VOTER_ROLL_COLUMNS = [
  'voterIdentifier',
  'label',
  'weight',
  'holderUserId',
  'holderEmail',
  'isGuest',
] as const;

export const BUILT_IN_BADGE_IDS = BUILT_IN_BADGES.map((b) => b.id);

export const DEFAULT_TIMEZONE = 'Europe/Brussels';

export interface VotingRules {
  excludeAbstentions: boolean;
  simpleStrict: boolean;
  twoThirdsInclusive: boolean;
}

export const DEFAULT_VOTING_RULES: VotingRules = {
  excludeAbstentions: true,
  simpleStrict: true,
  // ESN Statutes 33.2(c): "more than two-thirds (2/3) of the votes cast", so exactly 2/3 fails.
  twoThirdsInclusive: false,
};

export const MIN_TICKET_WEIGHT = 1;
export const MAX_TICKET_WEIGHT = 999_999;
export const MAX_VOTERS_PER_SESSION = 10_000;
export const MIN_BALLOT_OPTIONS = 2;
export const MAX_BALLOT_OPTIONS = 100;
export const MIN_SESSION_DURATION_MINUTES = 10;
export const ROLL_CALL_QR_WINDOW_SECONDS = 10;
export const ROLL_CALL_NUMBER_LENGTH = 4;

export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024;
export const THUMBNAIL_MAX_PX = 600;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'] as const;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
] as const;

export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
] as const;

export const DRAFT_TTL_DAYS = 365;

export const MAX_NATIONAL_ORGANISATIONS = 200;
export const MAX_SECTIONS_PER_ORGANISATION = 500;
