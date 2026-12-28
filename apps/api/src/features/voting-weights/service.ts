import {
  calculateVotingWeights,
  dayIn,
  daysBefore,
  type Fraction,
  isSameFraction,
  MAX_TICKET_WEIGHT,
  type PublishWeightsInput,
  parseGaRules,
  type VotingWeightsDto,
} from '@ga-app/shared';
import { isoDay, toDate } from '../../core/dates.js';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import { buildXlsx } from '../../core/spreadsheet.js';
import type { VotingWeightsRepository } from './repository.js';

export class VotingWeightsService {
  constructor(private readonly repo: VotingWeightsRepository) {}

  async get(eventId: string): Promise<VotingWeightsDto> {
    const [event, published, settings] = await Promise.all([
      this.repo.findEvent(eventId),
      this.repo.findPublished(eventId),
      this.repo.getSettings(),
    ]);
    if (!event) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    const rules = parseGaRules(settings?.gaRules);
    const startsOn = isoDay(event.startsOn);
    return {
      event: { id: event.id, name: event.name, startsOn },
      dates: startsOn
        ? {
            reference: daysBefore(startsOn, rules.weightReferenceDays),
            referenceOnline: daysBefore(startsOn, rules.weightReferenceOnlineDays),
            publishBy: daysBefore(startsOn, rules.weightPublishDays),
            today: dayIn(settings?.timezone ?? 'UTC', new Date()),
          }
        : null,
      published: published && {
        referenceDate: published.referenceDate.toISOString().slice(0, 10),
        publishedAt: published.publishedAt.toISOString(),
        equalShare: published.equalShare,
        rows: published.rows,
        totalWeight: published.rows.reduce((sum, row) => sum + row.weight, 0),
      },
    };
  }

  /** Publishing again replaces what was published, for when there was a mistake. */
  async publish(
    eventId: string,
    input: PublishWeightsInput,
    userId: string,
  ): Promise<VotingWeightsDto> {
    const { dates } = await this.get(eventId);
    if (!dates) {
      throw badRequest('ASSEMBLY_DATE_MISSING', 'The event does not have a first day yet');
    }
    const [organisations, settings] = await Promise.all([
      this.repo.listOrganisations(),
      this.repo.getSettings(),
    ]);
    const { equalVoteShare } = parseGaRules(settings?.gaRules);
    const seen = new Map(input.basis.map((row) => [row.code, row]));
    const isUnchanged =
      isSameFraction(input.equalShare, equalVoteShare) &&
      seen.size === organisations.length &&
      organisations.every((row) => {
        const before = seen.get(row.code);
        return (
          before?.sectionCount === row.sectionCount && before.hasVotingRight === row.hasVotingRight
        );
      });
    if (!isUnchanged) {
      throw conflict(
        'WEIGHTS_CHANGED',
        'The list of National Organisations or the rule was changed',
      );
    }
    const { rows, totalWeight } = calculateVotingWeights(organisations, equalVoteShare);
    if (totalWeight === 0) {
      throw badRequest('NO_WEIGHTS', 'No National Organisation has Sections and the right to vote');
    }
    if (rows.some((row) => row.weight > MAX_TICKET_WEIGHT)) {
      throw badRequest(
        'WEIGHTS_TOO_LARGE',
        'The exact weights are too large. Choose a part with a smaller number below the line',
      );
    }
    await this.repo.publish(eventId, {
      referenceDate: toDate(input.hasOnlineVoting ? dates.referenceOnline : dates.reference),
      equalShare: equalVoteShare,
      rows,
      publishedById: userId,
    });
    return this.get(eventId);
  }

  async withdraw(eventId: string): Promise<void> {
    if (!(await this.repo.withdraw(eventId))) throw notPublished();
  }

  async export(eventId: string): Promise<{ file: Buffer; name: string }> {
    const { event, published } = await this.get(eventId);
    if (!published) throw notPublished();
    const { rows, totalWeight, referenceDate, publishedAt, equalShare } = published;
    const file = await buildXlsx([
      {
        name: 'Voting weights',
        header: ['Country', 'Code', 'Sections', 'Right to vote', 'Votes', 'Percentage'],
        rows: rows.map((row) => [
          row.name,
          row.code,
          row.sectionCount,
          row.hasVotingRight ? 'yes' : 'no',
          row.weight,
          (row.weight * 100) / totalWeight,
        ]),
      },
      {
        name: 'About',
        header: ['Subject', 'Value'],
        rows: [
          ['Assembly', event.name],
          ['Reference date', referenceDate],
          ['Published at', publishedAt],
          ['Total votes', totalWeight],
          ['Calculation', calculationText(equalShare)],
          ['Votes', 'Exact whole numbers with the same proportions as the percentages'],
        ],
      },
    ]);
    return { file, name: `voting-weights-${event.name}.xlsx` };
  }
}

function calculationText({ numerator, denominator }: Fraction): string {
  const rest = `${denominator - numerator}/${denominator}`;
  return `${numerator}/${denominator} divided by the number of NOs with the right to vote, plus ${rest} divided by the number of their Sections, times the Sections of the NO`;
}

function notPublished() {
  return notFound('WEIGHTS_NOT_PUBLISHED', 'The voting weights are not published yet');
}
