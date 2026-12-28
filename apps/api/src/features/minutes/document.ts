import {
  approvalOutcome,
  type BallotResultDto,
  lacksQuorum,
  type MajorityType,
  type QuorumDto,
  type QuorumRule,
  type SpeakerKind,
  type SpeakerRequestType,
  toPercentage,
  type VotingResultsDto,
  type VotingSessionType,
} from '@ga-app/shared';
import type { Block, Text, TextPart } from '../../core/text-document.js';

export interface MinutesVote {
  id: string;
  name: string;
  type: VotingSessionType;
  /** Null until the results are published. */
  results: VotingResultsDto | null;
  /** Only for a roll call. */
  seats: ReadonlyArray<{
    label: string;
    holder: string | null;
    weight: number;
    isPresent: boolean;
  }>;
}

export interface MinutesProposal {
  id: string;
  /** With its number, such as "P1: More days for documents". */
  name: string;
  proposerName: string;
  result: 'ADOPTED' | 'REJECTED' | 'WITHDRAWN' | null;
  voteId: string | null;
  amendments: ReadonlyArray<Omit<MinutesProposal, 'amendments'>>;
}

export interface MinutesItem {
  id: string;
  title: string;
  description: string;
  /** Days are YYYY-MM-DD, in the time zone of the app. */
  day: string | null;
  isDone: boolean;
  proposalId: string | null;
  voteId: string | null;
  topic: { name: string; url: string } | null;
  /** Everybody who had the floor, in that order, and then the questions that were covered already. */
  speakers: ReadonlyArray<{
    name: string;
    origin: string;
    type: SpeakerRequestType;
    kind: SpeakerKind | null;
    title: string;
    context: string;
    /** Who covered the question, when it did not need the floor any more. */
    coveredBy: string | null;
  }>;
}

export interface MinutesInput {
  eventName: string;
  firstDay: string | null;
  lastDay: string | null;
  sendBy: string | null;
  madeOn: string;
  /** What a seat is called here, such as "National Organisation". */
  seatName: string;
  items: readonly MinutesItem[];
  proposals: readonly MinutesProposal[];
  /** In the order they were held. */
  votes: readonly MinutesVote[];
}

const MAJORITY: Record<MajorityType, string> = {
  RELATIVE: 'relative majority',
  SIMPLE: 'simple majority',
  TWO_THIRDS: 'two-thirds majority',
};
const QUORUM: Record<QuorumRule, string> = {
  HALF_OF_VOTES: 'more than half of the votes',
  HALF_OF_SEATS: 'more than half of the members',
  FOUR_FIFTHS_OF_SEATS: 'four fifths of the members',
  NONE: 'none',
};
const VOTE_TYPE: Record<VotingSessionType, string> = {
  FORM_SECRET: 'Secret vote',
  FORM_PUBLIC: 'Public vote',
  IMMEDIATE: 'Show of hands',
  ROLL_CALL: 'Roll call',
};
const PROPOSAL_RESULT = { ADOPTED: 'Adopted', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn' };
const SPEAKER_NOTE: Record<SpeakerRequestType, string> = {
  SPEAK: '',
  RESPONSE: ' (response)',
  PROCEDURAL: ' (procedural proposal)',
};

const SPEAKER_KIND: Record<SpeakerKind, string> = {
  QUESTION: ' (question)',
  COMMENT: ' (comment)',
  DISCUSSION: ' (discussion)',
};

const todo = (text: string): TextPart => ({ text: `[${text}]`, highlight: true });
const bold = (text: string): TextPart => ({ text, bold: true });
const heading = (level: 1 | 2 | 3, text: string): Block => ({ type: 'heading', level, text });
const paragraph = (...text: Array<string | TextPart>): Block => ({ type: 'paragraph', text });
const percent = (value: number) => `${value.toFixed(2)}%`;

function formatDay(day: string): string {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

/**
 * The minutes as far as the app knows them. What only people can write is a note between
 * brackets, so that nobody has to look for what is missing.
 */
export function minutesBlocks(input: MinutesInput): Block[] {
  const owners = findVoteOwners(input);
  const loose = input.votes.filter((vote) => vote.results && !owners.has(vote.id));
  return [
    ...frontPage(input),
    ...checklist(input),
    { type: 'pageBreak' },
    ...foreword(input),
    ...bodies(),
    ...decisions(input),
    ...agenda(input, owners),
    ...(loose.length > 0
      ? [heading(1, 'Votes that are not linked to the agenda'), ...loose.flatMap(voteBlocks(input))]
      : []),
    heading(1, 'Technical problems'),
    paragraph(
      todo(
        'Describe every technical problem that disturbed the participation or a vote, and what was done about it. Or write that there were none.',
      ),
    ),
    ...signatures(),
  ];
}

function frontPage({ eventName, firstDay, lastDay, madeOn }: MinutesInput): Block[] {
  const days = [...new Set([firstDay, lastDay])].filter((day) => day !== null).map(formatDay);
  return [
    { type: 'title', text: eventName },
    { type: 'subtitle', text: 'Minutes' },
    { type: 'subtitle', text: days.length > 0 ? days.join(' to ') : [todo('Dates')] },
    { type: 'subtitle', text: [todo('Place')] },
    paragraph('Minutes prepared by ', todo('name and position')),
    paragraph(`Draft made with the GA app on ${formatDay(madeOn)}.`),
  ];
}

function checklist({ lastDay, sendBy, items, votes }: MinutesInput): Block[] {
  const unpublished = votes.filter((vote) => !vote.results).map((vote) => vote.name);
  const notDone = items.filter((item) => !item.isDone).map((item) => item.title);
  const quoted = (names: string[]) => names.map((name) => `“${name}”`).join(', ');
  return [
    heading(2, 'Before you send these minutes (delete this list)'),
    {
      type: 'bullets',
      items: [
        [
          'Replace every ',
          todo('note between brackets'),
          ' and check the rest against your own notes.',
        ],
        ...(unpublished.length > 0
          ? [
              [
                bold('Votes left out, because their results are not published: '),
                `${quoted(unpublished)}. Publish them and make the draft again, or remove this point.`,
              ],
            ]
          : []),
        ...(notDone.length > 0
          ? [
              [
                bold('Items that are not ticked off on the agenda: '),
                `${quoted(notDone)}. Remove what was not discussed.`,
              ],
            ]
          : []),
        'Have the chairing team sign the minutes.',
        sendBy && lastDay
          ? [
              'Send them to all members by ',
              bold(formatDay(sendBy)),
              `. This counts from ${formatDay(lastDay)}, the last day on the agenda.`,
            ]
          : 'Send them to all members in time. Fill in the first day of the event in the app to see the date here.',
        'Add the signed minutes to the register of the association.',
      ],
    },
  ];
}

function foreword({ eventName }: MinutesInput): Block[] {
  return [
    heading(1, 'Foreword'),
    paragraph(
      `This document contains the minutes of ${eventName}. The meeting took place `,
      todo('in person, or in a semi-virtual form with the platform that was used'),
      '.',
    ),
    paragraph(
      'These minutes are a summary and not a literal transcription. Some contributions were shortened to make them easier to read.',
    ),
    paragraph(todo('Links to the documents, the participants and the recording')),
  ];
}

function bodies(): Block[] {
  const names = [
    'General Assembly Chairing Team',
    'International Board',
    'Arbitration Board',
    'Audit Commission',
  ];
  return [
    heading(1, 'Attendance of the statutory bodies'),
    {
      type: 'table',
      header: ['Body', 'Present'],
      widths: [2, 3],
      rows: names.map((name) => [name, [todo('Positions and names')]]),
    },
  ];
}

/** Statutes 40.1: the minutes have a record of all decisions. */
function decisions({ votes, proposals }: MinutesInput): Block[] {
  const published = new Set(votes.filter((vote) => vote.results).map((vote) => vote.id));
  const rows: Text[][] = [
    ...votes.flatMap((vote) => {
      const quorum = vote.results?.quorum ?? null;
      return (vote.results?.ballots ?? []).map((ballot) => [
        ballot.text,
        capitalise(MAJORITY[ballot.majorityType]),
        outcomeOf(ballot, quorum),
      ]);
    }),
    // Decided without a vote in the app, for example because nobody objected.
    ...proposals
      .flatMap((proposal) => [...proposal.amendments, proposal])
      .filter(({ result, voteId }) => result && !(voteId && published.has(voteId)))
      .map(({ name, result }) => [name, '', result ? PROPOSAL_RESULT[result] : '']),
  ];
  return [
    heading(1, 'Decisions'),
    rows.length > 0
      ? {
          type: 'table',
          header: ['Decision', 'Required', 'Outcome'],
          widths: [5, 2, 4],
          rows,
        }
      : paragraph(todo('The app has no published votes. List the decisions here.')),
    paragraph(
      todo('Add decisions that were taken without a vote in the app, or remove this note.'),
    ),
  ];
}

function agenda(input: MinutesInput, owners: ReadonlyMap<string, MinutesItem>): Block[] {
  if (input.items.length === 0) {
    return [heading(1, 'Agenda'), paragraph(todo('The agenda in the app is empty.'))];
  }
  const blocks: Block[] = [];
  let day: string | null = null;
  for (const [index, item] of input.items.entries()) {
    // An item without a time belongs to the day of the item before it.
    if (item.day && item.day !== day) {
      day = item.day;
      blocks.push(heading(1, formatDay(day)));
    } else if (index === 0) {
      blocks.push(heading(1, 'Agenda'));
    }
    blocks.push(...itemBlocks(item, input, owners));
  }
  return blocks;
}

function itemBlocks(
  item: MinutesItem,
  input: MinutesInput,
  owners: ReadonlyMap<string, MinutesItem>,
): Block[] {
  const proposal = input.proposals.find((entry) => entry.id === item.proposalId);
  const linked = new Set(voteIdsOf(item, input.proposals));
  const votes = input.votes.filter((vote) => vote.results && linked.has(vote.id));
  const isOnlyRollCall = votes.length > 0 && votes.every((vote) => vote.type === 'ROLL_CALL');
  return [
    heading(2, item.title),
    paragraph(todo('Name and position of the presenter')),
    ...(item.topic
      ? [
          paragraph('Documents and questions beforehand: ', {
            text: item.topic.name,
            link: item.topic.url,
          }),
        ]
      : []),
    ...(proposal ? proposalBlocks(proposal) : []),
    // A roll call has no presentation or questions.
    ...(isOnlyRollCall && item.speakers.length === 0
      ? []
      : [
          heading(3, 'Presentation summary'),
          ...(item.description ? [paragraph(item.description)] : []),
          paragraph(todo('Summary of the presentation')),
          ...discussion(item),
        ]),
    ...votes.flatMap((vote) => {
      const owner = owners.get(vote.id);
      return !owner || owner.id === item.id
        ? voteBlocks(input)(vote)
        : [paragraph(`The results of “${vote.name}” are under “${owner.title}”.`)];
    }),
  ];
}

function proposalBlocks(proposal: MinutesProposal): Block[] {
  const line = ({ name, proposerName, result }: Omit<MinutesProposal, 'amendments'>): Text => [
    bold(name),
    `, proposed by ${proposerName}. `,
    result ? `${PROPOSAL_RESULT[result]}.` : todo('Outcome'),
  ];
  return [
    { type: 'paragraph', text: line(proposal) },
    ...(proposal.amendments.length > 0
      ? [
          paragraph('Amendments:'),
          { type: 'bullets' as const, items: proposal.amendments.map(line) },
        ]
      : []),
  ];
}

function discussion({ speakers }: MinutesItem): Block[] {
  return [
    heading(3, 'Question round'),
    ...(speakers.length > 0
      ? speakers.flatMap(({ name, origin, type, kind, title, context, coveredBy }) => [
          paragraph(
            bold(
              [name, origin].filter(Boolean).join(' - ') +
                (kind ? SPEAKER_KIND[kind] : SPEAKER_NOTE[type]),
            ),
            title ? `: ${title}. ` : ': ',
            coveredBy ? `Already covered by ${coveredBy}.` : todo('Summary'),
          ),
          // What they wrote beforehand helps to write the summary, but is not what they said.
          // Outside the note, because the text of a note is not escaped.
          ...(context ? [paragraph(todo('Written beforehand'), ' ', context)] : []),
        ])
      : [
          paragraph(
            todo(
              'Nobody was on the speakers’ list. Write that no questions were asked, or add them.',
            ),
          ),
        ]),
  ];
}

const voteBlocks =
  ({ seatName }: MinutesInput) =>
  (vote: MinutesVote): Block[] => {
    if (!vote.results) return [];
    const { quorum, rules, ballots, isWeighted } = vote.results;
    if (vote.type === 'ROLL_CALL') {
      return [
        heading(3, `Roll call: ${vote.name}`),
        {
          type: 'table',
          header: [seatName, 'Represented by', 'Present', ...(isWeighted ? ['Votes'] : [])],
          widths: isWeighted ? [4, 4, 2, 2] : [4, 4, 2],
          rows: vote.seats.map((seat) => [
            seat.label,
            seat.holder ?? '',
            seat.isPresent ? 'Yes' : 'No',
            ...(isWeighted ? [String(seat.weight)] : []),
          ]),
        },
        quorumLine(quorum),
      ];
    }
    return [
      heading(3, `Voting: ${vote.name}`),
      paragraph(
        `${VOTE_TYPE[vote.type]}. `,
        rules.excludeAbstentions
          ? 'Abstentions and votes that were not cast do not count for the majority.'
          : 'Abstentions count for the majority, votes that were not cast do not.',
      ),
      quorumLine(quorum),
      ...ballots.flatMap((ballot) => ballotBlocks(ballot, quorum)),
    ];
  };

function quorumLine(quorum: QuorumDto | null): Block {
  if (!quorum) {
    return paragraph(
      bold('Quorum: '),
      todo('The app had no roll call for this vote. Write how the quorum was checked.'),
    );
  }
  const { rule, isMet, presentSeats, totalSeats, presentWeight, totalWeight } = quorum;
  const present = `${presentSeats} of ${totalSeats} seats were present, with ${presentWeight} of ${totalWeight} votes`;
  return paragraph(
    bold(`Quorum: ${rule === 'NONE' ? 'not required' : isMet ? 'reached' : 'not reached'}. `),
    `${present} (roll call “${quorum.rollCallName}”).`,
    rule === 'NONE' ? '' : ` Required: ${QUORUM[rule]}.`,
    quorum.seatsNotOnRollCall > 0
      ? ` Seats that were not on the roll call and count as absent: ${quorum.seatsNotOnRollCall}.`
      : '',
  );
}

function ballotBlocks(ballot: BallotResultDto, quorum: QuorumDto | null): Block[] {
  const total = BigInt(ballot.castWeight) + BigInt(ballot.absentWeight);
  const ofAll = (weight: number) => percent(toPercentage(BigInt(weight), total));
  const hasQuorum = !lacksQuorum(quorum);
  // Only public votes and shows of hands have voters. A secret vote never gets here with names.
  const breakdown = [
    ...ballot.options.map(({ label, voters }) => ({ label, voters })),
    { label: 'Abstain', voters: ballot.abstainVoters },
  ].filter(({ voters }) => voters && voters.length > 0);
  return [
    {
      type: 'paragraph',
      text: [bold(`${ballot.text} (${MAJORITY[ballot.majorityType]})`)],
      keepWithNext: true,
    },
    {
      type: 'table',
      header: ['Option', 'Votes', '% of all votes', '% of votes that count'],
      widths: [5, 2, 2, 3],
      rows: [
        ...ballot.options.map((option) => {
          const cells = [
            option.label,
            String(option.weight),
            percent(option.rawPercent),
            percent(option.validPercent),
          ];
          return hasQuorum && option.optionId === ballot.winnerOptionId
            ? cells.map((cell) => [bold(cell)])
            : cells;
        }),
        ['Abstain', String(ballot.abstainWeight), ofAll(ballot.abstainWeight), ''],
        ['Absent', String(ballot.absentWeight), ofAll(ballot.absentWeight), ''],
      ],
    },
    ...(breakdown.length > 0
      ? [
          {
            type: 'bullets' as const,
            items: breakdown.map(({ label, voters }) => [
              bold(`${label}: `),
              (voters ?? []).join(', '),
            ]),
          },
        ]
      : []),
    paragraph(bold('Outcome: '), outcomeOf(ballot, quorum)),
  ];
}

function outcomeOf(ballot: BallotResultDto, quorum: QuorumDto | null): string {
  if (lacksQuorum(quorum)) return 'Quorum not reached — no valid decision.';
  const winner = ballot.options.find((option) => option.optionId === ballot.winnerOptionId);
  const outcome = approvalOutcome(ballot);
  if (winner && outcome) {
    return `${PROPOSAL_RESULT[outcome]}: “${winner.label}” had ${percent(winner.validPercent)}.`;
  }
  if (winner) return `“${winner.label}” won with ${percent(winner.validPercent)}.`;
  if (ballot.isTie) return 'Tied, so no option won.';
  if (ballot.validWeight === 0) return 'No votes that count were cast.';
  return `No option reached the required ${MAJORITY[ballot.majorityType]}.`;
}

function signatures(): Block[] {
  return [
    heading(1, 'Signatures'),
    paragraph('On behalf of the General Assembly Chairing Team:'),
    {
      type: 'table',
      header: ['Name and position', 'Date', 'Signature'],
      widths: [4, 2, 4],
      rows: [1, 2, 3].map(() => [[todo('Name, position')], '', '\n']),
    },
  ];
}

/** The votes an item is about: on the proposal, on its amendments, and of the item itself. */
function voteIdsOf(item: MinutesItem, proposals: readonly MinutesProposal[]): string[] {
  const proposal = proposals.find((entry) => entry.id === item.proposalId);
  return [
    item.voteId,
    ...(proposal ? [proposal, ...proposal.amendments].map(({ voteId }) => voteId) : []),
  ].filter((id) => id !== null);
}

/**
 * One voting round can decide on several items. Its results are printed once: at the item with the
 * vote itself, or else at the first item with a proposal it decides on.
 */
function findVoteOwners({ items, proposals }: MinutesInput): Map<string, MinutesItem> {
  const owners = new Map<string, MinutesItem>();
  const claim = (id: string, item: MinutesItem) => {
    if (!owners.has(id)) owners.set(id, item);
  };
  for (const item of items) if (item.voteId) claim(item.voteId, item);
  for (const item of items) for (const id of voteIdsOf(item, proposals)) claim(id, item);
  return owners;
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
