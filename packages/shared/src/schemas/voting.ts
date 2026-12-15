import { z } from 'zod';

export const MajorityTypeSchema = z.enum(['RELATIVE', 'SIMPLE', 'TWO_THIRDS']);
export type MajorityType = z.infer<typeof MajorityTypeSchema>;

export const VotingSessionTypeSchema = z.enum([
  'FORM_PUBLIC',
  'FORM_SECRET',
  'IMMEDIATE',
  'ROLL_CALL',
]);
export type VotingSessionType = z.infer<typeof VotingSessionTypeSchema>;
