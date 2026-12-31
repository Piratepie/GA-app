import { render, screen } from '@testing-library/react';
import { Ticket } from 'lucide-react';
import { expect, it } from 'vitest';
import { Facts } from './facts';
import { IconFacts } from './icon-facts';

it('shows a zero with its name, and leaves out what has no value', () => {
  render(
    <>
      <Facts
        facts={[
          ['Voters', 0],
          ['Event', null],
        ]}
      />
      <IconFacts facts={[[Ticket, 'Seats', 0]]} />
    </>,
  );
  expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual([
    'Voters',
    'Seats',
  ]);
  expect(screen.getAllByRole('definition').map(({ textContent }) => textContent)).toEqual([
    '0',
    '0',
  ]);
});
