import { z } from 'zod';

export const StatisticEntityTypeSchema = z.enum([
  'TOPICS',
  'OPPORTUNITIES',
  'COMMUNICATIONS',
  'DEADLINES',
  'USEFUL_LINKS',
  'AGENDA',
  'PROPOSALS',
]);
export type StatisticEntityType = z.infer<typeof StatisticEntityTypeSchema>;

export const StatisticGranularitySchema = z.enum(['HOURLY', 'DAILY', 'MONTHLY']);
export type StatisticGranularity = z.infer<typeof StatisticGranularitySchema>;

const isoDate = z.iso.datetime({ offset: true });

export const StatisticsQuerySchema = z
  .object({
    entityType: StatisticEntityTypeSchema,
    entityId: z.string().min(1).optional(),
    since: isoDate,
    to: isoDate,
    granularity: StatisticGranularitySchema,
  })
  .refine(({ since, to }) => Date.parse(since) <= Date.parse(to), {
    path: ['to'],
    message: 'The end must not be before the start',
  });
export type StatisticsQuery = z.infer<typeof StatisticsQuerySchema>;

const series = z.record(z.string(), z.array(z.number().int()));

/** Stands for all countries or sections that are too small to name. */
export const SMALL_GROUPS = '*';

/** Everything counts different people, never page views. */
export const StatisticsSchema = z.object({
  /** Start of every interval, in UTC. All series have one number for each of these. */
  timePoints: z.array(z.string()),
  totals: z.object({
    countries: z.number().int(),
    sections: z.number().int(),
    users: z.number().int(),
  }),
  byCountry: series,
  bySection: series,
  /** People over the whole period. Adding up a series would count somebody more than once. */
  usersByCountry: z.record(z.string(), z.number().int()),
  usersBySection: z.record(z.string(), z.number().int()),
  /** Countries and sections with fewer people are together under `SMALL_GROUPS`. */
  smallestGroup: z.number().int(),
});
export type StatisticsDto = z.infer<typeof StatisticsSchema>;

export const StatisticsOverviewQuerySchema = z
  .object({
    /** Left out: everything together. */
    entityType: StatisticEntityTypeSchema.optional(),
    since: isoDate,
    to: isoDate,
    granularity: StatisticGranularitySchema,
  })
  .refine(({ since, to }) => Date.parse(since) <= Date.parse(to), {
    path: ['to'],
    message: 'The end must not be before the start',
  });
export type StatisticsOverviewQuery = z.infer<typeof StatisticsOverviewQuerySchema>;

const count = z.number().int();
/** `null` when there are too few people to show a number. */
const guardedCount = count.nullable();

/** The use of the whole app. "People" are different people who read something. */
export const StatisticsOverviewSchema = z.object({
  /** Start of every interval, in UTC, with the people in that interval. */
  timeline: z.array(z.object({ start: z.string(), people: count })),
  people: count,
  /** People in the period of the same length right before this one. */
  peopleBefore: count,
  /** People who came on more than one day. */
  peopleReturning: count,
  /** How many countries and sections these people come from. */
  readerCountries: count,
  readerSections: count,
  /** Members who have ever signed in, whatever the period. */
  accounts: count,
  newAccounts: count,
  /** Numbers below this are `null` for a country or a section. */
  smallestGroup: count,
  countries: z.array(z.object({ name: z.string(), accounts: count, people: guardedCount })),
  sections: z.array(
    z.object({ name: z.string(), country: z.string(), accounts: count, people: guardedCount }),
  ),
  byType: z.array(z.object({ entityType: StatisticEntityTypeSchema, people: count })),
  mostRead: z.array(
    z.object({
      entityType: StatisticEntityTypeSchema,
      entityId: z.string(),
      name: z.string(),
      people: count,
    }),
  ),
  /** How often something was done, in the period. */
  activity: z.object({
    questions: count,
    answers: count,
    liveMessages: count,
    upvotes: count,
    applications: count,
    proposals: count,
    floorRequests: count,
  }),
  /** Votes that ended in the period. `null` for somebody who cannot see votes. */
  turnout: z
    .array(z.object({ id: z.string(), name: z.string(), seats: count, voted: count }))
    .nullable(),
});
export type StatisticsOverviewDto = z.infer<typeof StatisticsOverviewSchema>;

export const CleanupResultSchema = z.object({
  sessions: z.number().int(),
  drafts: z.number().int(),
  statistics: z.number().int(),
  notifications: z.number().int(),
  applications: z.number().int(),
  voterAddresses: z.number().int(),
  voterEmails: z.number().int(),
  delegations: z.number().int(),
  speakerRequests: z.number().int(),
  motions: z.number().int(),
  agendaAmendments: z.number().int(),
  files: z.number().int(),
});
export type CleanupResultDto = z.infer<typeof CleanupResultSchema>;
