import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Steps } from './steps';

describe('Steps', () => {
  it('says which step is done and which one goes on', () => {
    render(
      <Steps
        start={2}
        currentId="b"
        steps={[
          { id: 'a', title: 'Sent', detail: '1 May', isDone: true },
          { id: 'b', title: 'In review' },
          { id: 'c', title: 'Answer' },
        ]}
      />,
    );
    const [done, current, later] = screen.getAllByRole('listitem');
    expect(done).toHaveTextContent('Sent (Done)1 May');
    expect(done).not.toHaveAttribute('aria-current');
    expect(current).toHaveAttribute('aria-current', 'step');
    expect(current).toHaveTextContent('3In review');
    expect(later).toHaveTextContent('4Answer');
    expect(screen.getByRole('list')).toHaveAttribute('start', '2');
  });
});
