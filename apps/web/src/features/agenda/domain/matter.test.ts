import { expect, it } from 'vitest';
import { itemMatter } from './matter';

const item = {
  description: '',
  hasContext: false,
  proposal: { id: 'proposal', name: 'More trains' },
  topic: { id: 'topic', name: null },
};
const nothingHidden = { proposals: false, topics: false };

it('leaves out what the reader may not see, and what is switched off', () => {
  expect(itemMatter(item, nothingHidden)).toEqual({
    proposalId: 'proposal',
    topicId: null,
    hasAny: true,
  });
  expect(itemMatter(item, { proposals: true, topics: false }).hasAny).toBe(false);
});

it('counts an explanation without any link', () => {
  const plain = { ...item, proposal: null, topic: null };
  expect(itemMatter(plain, nothingHidden).hasAny).toBe(false);
  expect(itemMatter({ ...plain, hasContext: true }, nothingHidden).hasAny).toBe(true);
});
