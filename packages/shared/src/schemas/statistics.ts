import { z } from 'zod';

export const StatisticEntityTypeSchema = z.enum([
  'TOPICS',
  'OPPORTUNITIES',
  'COMMUNICATIONS',
  'DEADLINES',
  'USEFUL_LINKS',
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
});
export type StatisticsDto = z.infer<typeof StatisticsSchema>;

export const CleanupResultSchema = z.object({
  sessions: z.number().int(),
  drafts: z.number().int(),
  statistics: z.number().int(),
  notifications: z.number().int(),
  applications: z.number().int(),
  privateFiles: z.number().int(),
});
export type CleanupResultDto = z.infer<typeof CleanupResultSchema>;
