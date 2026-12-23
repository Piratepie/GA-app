import type { PracticePersonKind } from '@ga-app/shared';

/**
 * Everybody in the practice GA. The names and sections are made up so that nobody can mistake them
 * for real ones, and their e-mail addresses end in .invalid, which never exists.
 */
export interface PracticePerson {
  id: string;
  firstName: string;
  lastName: string;
  kind: PracticePersonKind;
  section: string;
  country: string;
  /** ESN Accounts role, for topics that are only open to some roles. */
  esnRole: string;
}

export interface PracticeSeat {
  voterIdentifier: string;
  label: string;
  weight: number;
  holderUserId: string | null;
  isGuest?: boolean;
}

const delegate = (
  id: string,
  firstName: string,
  lastName: string,
  section: string,
  country: string,
): PracticePerson => ({
  id: `practice_${id}`,
  firstName,
  lastName,
  kind: 'DELEGATE',
  section: `ESN ${section}`,
  country,
  esnRole: 'local.regularboardmember',
});

export const CHAIR_ID = 'practice_chair';
export const SCRUTINEER_ID = 'practice_scrutineer';

export const PRACTICE_PEOPLE: readonly PracticePerson[] = [
  {
    id: CHAIR_ID,
    firstName: 'Charlie',
    lastName: 'Chair',
    kind: 'CHAIR',
    section: 'Practice team',
    country: 'Practice',
    esnRole: 'international.cnrsecretary',
  },
  {
    id: SCRUTINEER_ID,
    firstName: 'Sasha',
    lastName: 'Scrutineer',
    kind: 'SCRUTINEER',
    section: 'Practice team',
    country: 'Practice',
    esnRole: 'international.cnrsecretary',
  },
  delegate('atlantis', 'Alex', 'Anchor', 'Atlantis', 'Oceania'),
  delegate('avalon', 'Robin', 'Apple', 'Avalon', 'Mistland'),
  delegate('camelot', 'Quinn', 'Castle', 'Camelot', 'Mistland'),
  delegate('eldorado', 'Jamie', 'Gold', 'El Dorado', 'Goldland'),
  delegate('lilliput', 'Sam', 'Small', 'Lilliput', 'Oceania'),
  delegate('moonbase', 'Kim', 'Crater', 'Moonbase', 'Space'),
  delegate('northpole', 'Noa', 'Frost', 'North Pole', 'Polaria'),
  delegate('rainbow', 'Riley', 'Prism', 'Rainbow Valley', 'Goldland'),
  delegate('shangrila', 'Jules', 'Summit', 'Shangri-La', 'Highlands'),
  delegate('southpole', 'Toni', 'Penguin', 'South Pole', 'Polaria'),
  {
    id: 'practice_observer',
    firstName: 'Oli',
    lastName: 'Observer',
    kind: 'OBSERVER',
    section: 'ESN Wonderland',
    country: 'Mistland',
    esnRole: 'local.member',
  },
];

const WEIGHTS: Record<string, number> = {
  practice_atlantis: 3,
  practice_camelot: 2,
  practice_moonbase: 2,
};

/** One seat for each delegate, plus the two cases a team has to practise: a proxy and a guest. */
export const PRACTICE_SEATS: readonly PracticeSeat[] = [
  ...PRACTICE_PEOPLE.filter((person) => person.kind === 'DELEGATE').map((person) => ({
    voterIdentifier: person.id.replace('practice_', 'PRACTICE-').toUpperCase(),
    label: person.section,
    weight: WEIGHTS[person.id] ?? 1,
    holderUserId: person.id,
  })),
  {
    voterIdentifier: 'PRACTICE-NEVERLAND',
    label: 'ESN Neverland (proxy)',
    weight: 1,
    holderUserId: 'practice_atlantis',
  },
  {
    voterIdentifier: 'PRACTICE-WONDERLAND',
    label: 'ESN Wonderland (guest)',
    weight: 1,
    holderUserId: null,
    isGuest: true,
  },
];

export const emailOf = (person: PracticePerson): string => `${person.id}@rehearsal.invalid`;
