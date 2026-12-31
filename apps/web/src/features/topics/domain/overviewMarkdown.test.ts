import type { QaOverviewTopicDto } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { escapeMarkdown, overviewMarkdown } from './overviewMarkdown';

const ann = { id: 'a', name: 'Ann', section: '', country: '', avatarUrl: null };
const topic: QaOverviewTopicDto = {
  id: 't',
  name: 'Budget',
  categoryId: 'c',
  category: { name: 'Finance', color: 'ESNcyan' },
  event: { name: 'AGM' },
  subjects: ['Treasurer'],
  questions: [
    {
      id: 'q',
      author: ann,
      summary: 'Why *more*?',
      text: 'One\nTwo\n\nThree',
      createdAt: '1',
      numOfUpvotes: 0,
      answers: [{ id: 'x', author: ann, text: 'Costs\n\n- rent', createdAt: '2' }],
    },
    {
      id: 'r',
      author: ann,
      summary: 'When?',
      text: '',
      createdAt: '3',
      numOfUpvotes: 0,
      answers: [],
    },
  ],
};

describe('overviewMarkdown', () => {
  it('writes topics and questions as headings and answers as quotes', () => {
    const words = {
      title: 'All',
      summary: '2 questions',
      unanswered: 'Not answered yet.',
      askedBy: (author: { name: string } | null, date: string) =>
        `Asked by ${author?.name}, ${date}`,
      answeredBy: (author: { name: string }, date: string) => `Answer by ${author.name}, ${date}`,
    };
    expect(overviewMarkdown([topic], words)).toBe(`# All

2 questions

## Budget

AGM, Finance, Treasurer

### Why \\*more\\*?

*Asked by Ann, 1*

One  
Two

Three

> *Answer by Ann, 2*
>
> Costs
>
> \\- rent

### When?

*Asked by Ann, 3*

*Not answered yet.*
`);
  });

  it('keeps what people typed as plain text', () => {
    expect(escapeMarkdown('# a\n1. b\n<img> [x](y) a-b')).toBe(
      '\\# a\n1\\. b\n\\<img\\> \\[x\\](y) a-b',
    );
  });
});
