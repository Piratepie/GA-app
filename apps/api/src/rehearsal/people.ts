import type { PracticePersonKind } from '@ga-app/shared';

/**
 * Everybody in the practice GA. The names and countries are made up so that nobody can mistake them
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

const national = (
  kind: 'DELEGATE' | 'REPRESENTATIVE',
  id: string,
  firstName: string,
  lastName: string,
  country: string,
): PracticePerson => ({
  id: `practice_${id}`,
  firstName,
  lastName,
  kind,
  section: `ESN ${country}`,
  country,
  esnRole: 'national.regularboardmember',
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
  national('DELEGATE', 'atlantis', 'Alex', 'Anchor', 'Atlantis'),
  national('DELEGATE', 'avalon', 'Robin', 'Apple', 'Avalon'),
  national('DELEGATE', 'camelot', 'Quinn', 'Castle', 'Camelot'),
  national('DELEGATE', 'eldorado', 'Jamie', 'Gold', 'El Dorado'),
  national('DELEGATE', 'lilliput', 'Sam', 'Small', 'Lilliput'),
  national('DELEGATE', 'moonbase', 'Kim', 'Crater', 'Moonbase'),
  national('DELEGATE', 'northpole', 'Noa', 'Frost', 'North Pole'),
  national('DELEGATE', 'rainbow', 'Riley', 'Prism', 'Rainbow Valley'),
  national('DELEGATE', 'shangrila', 'Jules', 'Summit', 'Shangri-La'),
  national('DELEGATE', 'southpole', 'Toni', 'Penguin', 'South Pole'),
  // Colleagues of some of them, who take part without the vote
  national('REPRESENTATIVE', 'atlantis_2', 'Kit', 'Coral', 'Atlantis'),
  national('REPRESENTATIVE', 'lilliput_2', 'Max', 'Mini', 'Lilliput'),
  national('REPRESENTATIVE', 'moonbase_2', 'Luca', 'Lander', 'Moonbase'),
  national('REPRESENTATIVE', 'moonbase_3', 'Mika', 'Orbit', 'Moonbase'),
  {
    id: 'practice_observer',
    firstName: 'Oli',
    lastName: 'Observer',
    kind: 'OBSERVER',
    section: 'ESN Avalon Lake',
    country: 'Avalon',
    esnRole: 'local.member',
  },
];

/** The code, name and number of votes of each made-up National Organisation. */
export const PRACTICE_ORGANISATIONS = [
  { code: 'AT', name: 'Atlantis', votes: 3 },
  { code: 'AV', name: 'Avalon', votes: 1 },
  { code: 'CA', name: 'Camelot', votes: 2 },
  { code: 'ED', name: 'El Dorado', votes: 1 },
  { code: 'LI', name: 'Lilliput', votes: 1 },
  { code: 'MO', name: 'Moonbase', votes: 2 },
  { code: 'NE', name: 'Neverland', votes: 1 },
  { code: 'NP', name: 'North Pole', votes: 1 },
  { code: 'RV', name: 'Rainbow Valley', votes: 1 },
  { code: 'SL', name: 'Shangri-La', votes: 1 },
  { code: 'SP', name: 'South Pole', votes: 1 },
  { code: 'UT', name: 'Utopia', votes: 1 },
  { code: 'WO', name: 'Wonderland', votes: 1 },
  { code: 'XA', name: 'Xanadu', votes: 2 },
] as const;

/** Who votes for an organisation that sent nobody. Two proxies is the most that one person may hold. */
const PROXY_HOLDERS: Partial<Record<string, string>> = {
  Neverland: 'practice_atlantis',
  Utopia: 'practice_moonbase',
  Xanadu: 'practice_moonbase',
};

/** The organisations that somebody votes for as a proxy, next to their own. */
export const proxiesOf = (personId: string): string[] =>
  Object.keys(PROXY_HOLDERS).filter((name) => PROXY_HOLDERS[name] === personId);

/** One seat for each organisation, with the two cases a team has to practise: proxies and a guest. */
export const PRACTICE_SEATS: readonly PracticeSeat[] = PRACTICE_ORGANISATIONS.map(
  ({ code, name, votes }) => {
    const seat = { voterIdentifier: code, weight: votes };
    const proxyHolder = PROXY_HOLDERS[name];
    if (proxyHolder) {
      return { ...seat, label: `${name} (proxy)`, holderUserId: proxyHolder };
    }
    if (name === 'Wonderland') {
      return { ...seat, label: `${name} (guest)`, holderUserId: null, isGuest: true };
    }
    const voter = PRACTICE_PEOPLE.find(
      ({ kind, country }) => kind === 'DELEGATE' && country === name,
    );
    return { ...seat, label: name, holderUserId: voter?.id ?? null };
  },
);

export const emailOf = (person: PracticePerson): string => `${person.id}@rehearsal.invalid`;
