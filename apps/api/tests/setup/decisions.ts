import type { SavePastDecisionPayload } from '@ga-app/shared';

export const PAST_DECISION = {
  decidedOn: '2019-04-14',
  assembly: 'AGM Málaga 2019',
  title: 'A new membership fee',
  kind: 'INTERNAL_RULES',
  outcome: 'ADOPTED',
  inFavour: 210,
  against: 35,
  text: 'The fee is 2% of the budget.',
  sourceUrl: 'https://example.org/minutes-2019.pdf',
} satisfies SavePastDecisionPayload;
