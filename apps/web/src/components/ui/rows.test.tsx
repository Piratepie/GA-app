import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { Cell, Rows, RowTitle } from './rows';

it('gives every thing a row with its name first, and hides the names of the columns from readers', () => {
  render(
    <MemoryRouter>
      <Rows items={[{ id: '1' }]} names={['Topic', 'Status']} columns="">
        {({ id }) => (
          <>
            <RowTitle to={`/topics/${id}`}>Budget</RowTitle>
            <Cell>Live</Cell>
          </>
        )}
      </Rows>
    </MemoryRouter>,
  );
  expect(screen.getByRole('listitem')).toHaveTextContent(/^BudgetLive$/);
  expect(screen.getByRole('link', { name: 'Budget' })).toHaveAttribute('href', '/topics/1');
  expect(screen.getByText('Status').closest('[aria-hidden]')).not.toBeNull();
});
