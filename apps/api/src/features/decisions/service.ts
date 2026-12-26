import type {
  DecisionDto,
  DecisionImportResult,
  DecisionListDto,
  DecisionListQuery,
  RegisterVoteInput,
  SavePastDecisionInput,
} from '@ga-app/shared';
import { conflict, notFound } from '../../core/errors.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { buildRegister, type Decision, filterRegister, type PublishedVote } from './register.js';
import type { DecisionsRepository, PastDecisionData } from './repository.js';

export type PublishedVotesReader = () => Promise<PublishedVote[]>;

export class DecisionsService {
  constructor(
    private readonly repo: DecisionsRepository,
    private readonly listVotes: PublishedVotesReader,
  ) {}

  async list(query: DecisionListQuery, actor: CurrentUser): Promise<DecisionListDto> {
    const all = await this.read(actor);
    const found = filterRegister(all, query);
    const { page, pageSize } = query;
    return {
      decisions: found.slice((page - 1) * pageSize, page * pageSize).map(toSummary),
      assemblies: unique(all.map((decision) => decision.assembly)),
      years: unique(all.map((decision) => decision.decidedOn?.slice(0, 4))),
      canManage: canManage(actor),
      page,
      pageSize,
      total: found.length,
      totalPages: Math.ceil(found.length / pageSize),
    };
  }

  async get(id: string, actor: CurrentUser): Promise<DecisionDto> {
    const decision = (await this.read(actor)).find((entry) => entry.id === id);
    if (!decision) throw decisionNotFound();
    return { ...decision, canManage: canManage(actor) };
  }

  async create(input: SavePastDecisionInput, actor: CurrentUser): Promise<DecisionDto> {
    const id = await this.repo.create(toData(input));
    if (!id) throw duplicate();
    return this.get(`past-${id}`, actor);
  }

  async import(inputs: readonly SavePastDecisionInput[]): Promise<DecisionImportResult> {
    const imported = await this.repo.createMany(inputs.map(toData));
    return { imported, skipped: inputs.length - imported };
  }

  async update(id: string, input: SavePastDecisionInput, actor: CurrentUser): Promise<DecisionDto> {
    await this.requireFrom('PAST', id, actor);
    if (!(await this.repo.update(withoutPrefix(id), toData(input)))) throw duplicate();
    return this.get(id, actor);
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    await this.requireFrom('PAST', id, actor);
    await this.repo.delete(withoutPrefix(id));
  }

  /** Changes only how it is shown here; the vote and its results stay as they are. */
  async updateVote(id: string, input: RegisterVoteInput, actor: CurrentUser): Promise<DecisionDto> {
    await this.requireFrom('VOTE', id, actor);
    await this.repo.updateBallot(withoutPrefix(id), input);
    return this.get(id, actor);
  }

  /** The newest first. What the team left out does not exist for others. */
  private async read(actor: CurrentUser): Promise<Decision[]> {
    const [timezone, proposals, votes, past] = await Promise.all([
      this.repo.getTimezone(),
      this.repo.listPublishedProposals(),
      this.listVotes(),
      this.repo.listPast(),
    ]);
    const all = buildRegister({ timezone, proposals, votes, past });
    return canManage(actor) ? all : all.filter((decision) => decision.isIncluded);
  }

  private async requireFrom(
    source: DecisionDto['source'],
    id: string,
    actor: CurrentUser,
  ): Promise<void> {
    const decision = await this.get(id, actor);
    if (decision.source !== source) {
      throw conflict('DECISION_FROM_APP', 'Change this decision where it comes from');
    }
  }
}

const canManage = (actor: CurrentUser) => actor.permissions.has('decisions.manage');
const withoutPrefix = (id: string) => id.slice(id.indexOf('-') + 1);
const decisionNotFound = () => notFound('DECISION_NOT_FOUND', 'Decision not found');
const duplicate = () =>
  conflict('DECISION_EXISTS', 'The register already has this decision of this assembly');

const unique = (values: ReadonlyArray<string | null | undefined>): string[] => [
  ...new Set(values.filter((value) => typeof value === 'string')),
];

const toData = ({ decidedOn, ...input }: SavePastDecisionInput): PastDecisionData => ({
  ...input,
  decidedOn: new Date(decidedOn),
});

function toSummary(decision: Decision): DecisionListDto['decisions'][number] {
  const { id, source, reference, title, kind, outcome, result } = decision;
  const { isWithoutWinner, isWithoutQuorum } = decision;
  const { assembly, decidedOn, isIncluded } = decision;
  return {
    id,
    source,
    reference,
    title,
    kind,
    outcome,
    result,
    isWithoutWinner,
    isWithoutQuorum,
    assembly,
    decidedOn,
    isIncluded,
  };
}
