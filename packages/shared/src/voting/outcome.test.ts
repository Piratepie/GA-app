import { describe, expect, it } from 'vitest';
import { approvalOutcome } from './outcome.js';

const options = [{ optionId: 'yes' }, { optionId: 'no' }];

describe('approvalOutcome', () => {
  it('follows the option that won', () => {
    expect(approvalOutcome({ isApproval: true, winnerOptionId: 'yes', options })).toBe('ADOPTED');
    expect(approvalOutcome({ isApproval: true, winnerOptionId: 'no', options })).toBe('REJECTED');
  });

  it('says nothing without a winner, or about a choice between candidates', () => {
    expect(approvalOutcome({ isApproval: true, winnerOptionId: null, options })).toBeNull();
    expect(approvalOutcome({ isApproval: false, winnerOptionId: 'yes', options })).toBeNull();
  });
});
