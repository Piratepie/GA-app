import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OldVersionNotice } from './OldVersionNotice';

const monthsAgo = (months: number) => {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() - months, 1);
  return date.toISOString();
};

describe('OldVersionNotice', () => {
  it('shows from six months after the app was built', () => {
    const { rerender, container } = render(<OldVersionNotice builtAt={monthsAgo(5)} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<OldVersionNotice builtAt={monthsAgo(7)} />);
    expect(screen.getByRole('status')).toHaveTextContent('This version of the app is from');
  });
});
