import {
  approvalOutcome,
  type DecisionBallotDto,
  type DecisionDto,
  type DecisionKind,
  type DecisionListQuery,
  dayIn,
} from '@ga-app/shared';
import { isoDay } from '../../core/dates.js';
import { proposalReference } from '../../core/db/proposals.js';
import type { PastDecision } from '../../generated/prisma/client.js';
import type { ProposalRow } from './repository.js';

export type Decision = Omit<DecisionDto, 'canManage'>;

/** What the voting feature tells about one published vote. */
export interface PublishedVote {
  id: string;
  name: string;
  assembly: string | null;
  heldAt: Date;
  isWithoutQuorum: boolean;
  ballots: ReadonlyArray<{ kind: DecisionKind; isIncluded: boolean; result: DecisionBallotDto }>;
}

interface Sources {
  proposals: readonly ProposalRow[];
  votes: readonly PublishedVote[];
  past: readonly PastDecision[];
  timezone: string;
}

/**
 * The same decisions as in the draft minutes: every ballot with published results, and every
 * proposal with a decision. A ballot about a proposal is one entry together with that proposal.
 */
export function buildRegister({ proposals, votes, past, timezone }: Sources): Decision[] {
  const votesById = new Map(votes.map((vote) => [vote.id, vote]));
  const decided = (proposal: ProposalRow) =>
    decisionOf(proposal, votesById.get(proposal.votingSessionId ?? ''), proposals);
  const merged = new Set<string>();
  const fromProposals = proposals.flatMap((proposal): Decision[] => {
    const { ballot } = decided(proposal);
    if (ballot) merged.add(ballot.ballotId);
    if (!proposal.outcome && !ballot) return [];
    return [fromProposal(proposal, proposals, decided, timezone)];
  });
  const fromVotes = votes.flatMap((vote) =>
    vote.ballots
      .filter(({ result }) => !merged.has(result.ballotId))
      .map((ballot) => fromBallot(vote, ballot, timezone)),
  );
  // Within one day the order stays: the proposals by number, then the other votes.
  return [...fromProposals, ...fromVotes, ...past.map(fromPast)].sort((a, b) =>
    (b.decidedOn ?? '').localeCompare(a.decidedOn ?? ''),
  );
}

/**
 * One voting round can decide on several proposals, and a ballot does not say on which one. The
 * app names a ballot after its proposal. Without such a name only a single pair is certain.
 */
function findBallot(
  proposal: ProposalRow,
  vote: PublishedVote,
  proposals: readonly ProposalRow[],
): DecisionBallotDto | undefined {
  const named = vote.ballots.filter(({ result }) => result.text === ballotTitle(proposal));
  if (named.length === 1) return named[0]?.result;
  const isOnlyPair =
    vote.ballots.length === 1 &&
    proposals.filter((other) => other.votingSessionId === vote.id).length === 1;
  return isOnlyPair ? vote.ballots[0]?.result : undefined;
}

/** As the web app writes it when it prepares the vote. */
const ballotTitle = (proposal: ProposalRow) =>
  [proposalReference(proposal), proposal.title].filter(Boolean).join(': ').slice(0, 200);

function decisionOf(
  proposal: ProposalRow,
  vote: PublishedVote | undefined,
  proposals: readonly ProposalRow[],
) {
  const ballot = vote && findBallot(proposal, vote, proposals);
  // What a person recorded counts more than the roll call and the votes in the app
  const isWithoutQuorum = vote?.isWithoutQuorum === true && !proposal.outcome;
  const votedOutcome = ballot && !isWithoutQuorum ? approvalOutcome(ballot) : null;
  return { vote, ballot, isWithoutQuorum, outcome: proposal.outcome ?? votedOutcome };
}

function fromProposal(
  proposal: ProposalRow,
  proposals: readonly ProposalRow[],
  decided: (proposal: ProposalRow) => ReturnType<typeof decisionOf>,
  timezone: string,
): Decision {
  const { vote, ballot, isWithoutQuorum, outcome } = decided(proposal);
  return {
    ...resultOf(ballot, isWithoutQuorum, outcome),
    id: `proposal-${proposal.id}`,
    source: 'PROPOSAL',
    reference: proposalReference(proposal),
    title: proposal.title,
    kind: proposal.kind,
    outcome,
    assembly: proposal.event.name,
    decidedOn: vote ? dayIn(timezone, vote.heldAt) : isoDay(proposal.event.startsOn),
    isIncluded: true,
    text: proposal.proposedText,
    previousText: proposal.currentText,
    proposalId: proposal.id,
    amendments: proposals
      .filter((other) => other.parentId === proposal.id)
      .map((amendment) => ({
        id: `proposal-${amendment.id}`,
        title: ballotTitle(amendment),
        outcome: decided(amendment).outcome,
      }))
      .filter((amendment) => amendment.outcome),
    votingSession: vote ? { id: vote.id, name: vote.name } : null,
    pastVotes: null,
    sourceUrl: null,
  };
}

function fromBallot(
  vote: PublishedVote,
  { kind, isIncluded, result }: PublishedVote['ballots'][number],
  timezone: string,
): Decision {
  const outcome = vote.isWithoutQuorum ? null : approvalOutcome(result);
  return {
    ...resultOf(result, vote.isWithoutQuorum, outcome),
    id: `vote-${result.ballotId}`,
    source: 'VOTE',
    reference: null,
    title: result.text,
    kind,
    outcome,
    assembly: vote.assembly,
    decidedOn: dayIn(timezone, vote.heldAt),
    isIncluded,
    text: '',
    previousText: '',
    proposalId: null,
    amendments: [],
    votingSession: { id: vote.id, name: vote.name },
    pastVotes: null,
    sourceUrl: null,
  };
}

function resultOf(
  ballot: DecisionBallotDto | undefined,
  withoutQuorum: boolean,
  outcome: Decision['outcome'],
) {
  const isWithoutQuorum = ballot !== undefined && withoutQuorum;
  const winner = isWithoutQuorum
    ? undefined
    : ballot?.options.find((option) => option.optionId === ballot.winnerOptionId);
  const saysTheSame =
    ballot !== undefined && outcome !== null && approvalOutcome(ballot) === outcome;
  return {
    ballot: ballot ?? null,
    result: saysTheSame ? null : (winner?.label ?? null),
    isWithoutWinner: ballot !== undefined && !winner,
    isWithoutQuorum,
  };
}

function fromPast(row: PastDecision): Decision {
  const { inFavour, against, abstentions } = row;
  const hasVotes = [inFavour, against, abstentions].some((count) => count !== null);
  return {
    id: `past-${row.id}`,
    source: 'PAST',
    reference: null,
    title: row.title,
    kind: row.kind,
    outcome: row.outcome,
    result: row.result || null,
    isWithoutWinner: false,
    isWithoutQuorum: false,
    assembly: row.assembly,
    decidedOn: isoDay(row.decidedOn),
    isIncluded: true,
    text: row.text,
    previousText: '',
    proposalId: null,
    amendments: [],
    votingSession: null,
    ballot: null,
    pastVotes: hasVotes ? { inFavour, against, abstentions } : null,
    sourceUrl: row.sourceUrl,
  };
}

/** Without accents and capitals, so that "malaga" finds "Málaga". */
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word has to be somewhere in the decision. */
export function filterRegister(
  decisions: readonly Decision[],
  { search, assembly, year, kind, outcome }: DecisionListQuery,
): Decision[] {
  const words = normalize(search).split(/\s+/).filter(Boolean);
  return decisions.filter((decision) => {
    if (assembly && decision.assembly !== assembly) return false;
    if (year && !decision.decidedOn?.startsWith(year)) return false;
    if (kind && decision.kind !== kind) return false;
    if (outcome && decision.outcome !== outcome) return false;
    if (words.length === 0) return true;
    const { reference, title, result, text, previousText, votingSession } = decision;
    const content = normalize(
      [reference, title, decision.assembly, result, text, previousText, votingSession?.name].join(
        '\n',
      ),
    );
    return words.every((word) => content.includes(word));
  });
}
