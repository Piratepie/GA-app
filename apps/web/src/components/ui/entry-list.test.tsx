import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Badge } from './badge';
import { EntryList, EntryRow } from './entry-list';

describe('EntryRow', () => {
  it('puts the title before the badges and the facts, and leaves out empty facts', () => {
    render(
      <MemoryRouter>
        <EntryList>
          <li>
            <EntryRow
              title="Budget"
              to="/topics/1"
              badges={<Badge>Finance</Badge>}
              facts={['Live', '', false, null, '2 questions']}
            />
          </li>
        </EntryList>
      </MemoryRouter>,
    );
    expect(screen.getByRole('listitem')).toHaveTextContent(/^BudgetFinanceLive · 2 questions$/);
    expect(screen.getByRole('link', { name: 'Budget' })).toHaveAttribute('href', '/topics/1');
  });
});
