import type { GaRules } from '../schemas/ga-rules.js';
import type { ProposalDeadline, ProposalKind, ProposerType } from '../schemas/proposals.js';
import type { QuorumRule } from '../schemas/voting.js';

/** The calendar day of `now` in a time zone, as YYYY-MM-DD. */
export function dayIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Counts back calendar days, so summer time makes no difference. */
export function daysBefore(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export type DeadlineType = ProposalDeadline['type'];

/** Which of the three deadlines applies. */
export function deadlineTypeOf(proposal: {
  kind: ProposalKind;
  proposer: ProposerType;
  isAmendment: boolean;
}): DeadlineType {
  if (proposal.isAmendment) return 'AMENDMENT';
  if (proposal.proposer === 'BOARD' && proposal.kind !== 'OTHER') return 'BOARD';
  return 'GENERAL';
}

/** `today` is the day in the time zone of the app; the last day itself is still in time. */
export function proposalDeadlines(
  startsOn: string,
  rules: GaRules,
  today: string,
): ProposalDeadline[] {
  const days: [DeadlineType, submit: number, publish: number][] = [
    ['BOARD', rules.boardSubmitDays, rules.boardPublishDays],
    ['GENERAL', rules.submitDays, rules.publishDays],
    ['AMENDMENT', rules.amendmentSubmitDays, rules.amendmentPublishDays],
  ];
  return days.map(([type, submit, publish]) => {
    const submitBy = daysBefore(startsOn, submit);
    return { type, submitBy, publishBy: daysBefore(startsOn, publish), isOpen: today <= submitBy };
  });
}

/** The id of the majority that this proposal needs. */
export function proposalMajority(
  proposal: { kind: ProposalKind; isAmendment: boolean },
  rules: GaRules,
): string {
  if (proposal.isAmendment) return rules.amendmentMajority;
  switch (proposal.kind) {
    case 'STATUTES':
      return rules.statutesMajority;
    case 'INTERNAL_RULES':
      return rules.internalRulesMajority;
    case 'OTHER':
      return rules.otherMajority;
  }
}

/** Statutes 70.3 and 71.1 ask for half of the members, not half of the votes. */
export function proposalQuorum(kind: ProposalKind): QuorumRule {
  return kind === 'OTHER' ? 'HALF_OF_VOTES' : 'HALF_OF_SEATS';
}
