import { expect, it } from 'vitest';
import { itemMatter } from './matter';

const item = {
  proposal: { id: 'proposal', name: 'More trains' },
  topic: { id: 'topic', name: null },
};
const nothingHidden = { proposals: false, topics: false };

it('leaves out what the reader may not see, and what is switched off', () => {
  expect(itemMatter(item, nothingHidden)).toEqual({
    proposalId: 'proposal',
    topicId: null,
  });
  expect(itemMatter(item, { proposals: true, topics: false }).proposalId).toBeNull();
});
