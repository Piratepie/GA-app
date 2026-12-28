import { describe, expect, it } from 'vitest';
import { findVoter, proxiesOverLimit, type VoterChoice } from './voters.js';

const choice = (organisationId: string, voter: Partial<VoterChoice>): VoterChoice => ({
  organisationId,
  votingDelegateId: null,
  proxyOrganisationId: null,
  proxyUserId: null,
  ...voter,
});
const findAccepted = (entry: VoterChoice, all: readonly VoterChoice[]) =>
  findVoter({ ...entry, proxyAnswer: 'ACCEPTED' }, all);
const own = (organisationId: string, votingDelegateId: string) =>
  choice(organisationId, { votingDelegateId });
const toNo = (organisationId: string, proxyOrganisationId: string) =>
  choice(organisationId, { proxyOrganisationId });
const toPerson = (organisationId: string, proxyUserId: string) =>
  choice(organisationId, { proxyUserId });

describe('who casts the vote of an organisation', () => {
  it('is the Voting Delegate, the person with the proxy, or the delegate of the holder', () => {
    const be = own('BE', 'ann');
    const all = [be, toNo('NL', 'BE'), toPerson('FR', 'guest')];
    expect(all.map((entry) => findAccepted(entry, all))).toEqual([
      { userId: 'ann' },
      { userId: 'ann' },
      { userId: 'guest' },
    ]);
  });

  it('is nobody when a proxy leads to somebody who cannot vote', () => {
    const all = [toNo('NL', 'BE'), toNo('BE', 'FR'), choice('IT', {})];
    expect(all.map((entry) => findAccepted(entry, all))).toEqual([
      { problem: 'HOLDER_GAVE_PROXY' },
      { problem: 'HOLDER_NOT_REGISTERED' },
      { problem: 'NO_VOTER' },
    ]);
  });
});

describe('a proxy that its holder has to accept', () => {
  it('counts for nobody until they say yes, and an own Voting Delegate needs no answer', () => {
    const all = [own('BE', 'ann'), toNo('NL', 'BE'), toPerson('FR', 'guest')];
    const found = (proxyAnswer: 'DECLINED' | null) =>
      all.map((entry) => findVoter({ ...entry, proxyAnswer }, all));
    const waiting = { problem: 'PROXY_NOT_ANSWERED' };
    expect(found(null)).toEqual([{ userId: 'ann' }, waiting, waiting]);
    const declined = { problem: 'PROXY_DECLINED' };
    expect(found('DECLINED')).toEqual([{ userId: 'ann' }, declined, declined]);
  });
});

describe('the limit on proxies', () => {
  it('allows two and refuses the third', () => {
    const two = [own('BE', 'ann'), toNo('NL', 'BE'), toNo('FR', 'BE')];
    expect(proxiesOverLimit(two, 2)).toEqual([]);
    expect(proxiesOverLimit([...two, toNo('IT', 'BE')], 2)).toEqual(['NL', 'FR', 'IT']);
  });

  it('counts proxies for an organisation and for its Voting Delegate together', () => {
    const all = [own('BE', 'ann'), toNo('NL', 'BE'), toNo('FR', 'BE'), toPerson('IT', 'ann')];
    expect(proxiesOverLimit(all, 2)).toEqual(['NL', 'FR', 'IT']);
  });

  it('also counts for an organisation that has not registered yet', () => {
    const all = [toNo('NL', 'BE'), toNo('FR', 'BE'), toNo('IT', 'BE')];
    expect(proxiesOverLimit(all, 2)).toEqual(['NL', 'FR', 'IT']);
  });
});
