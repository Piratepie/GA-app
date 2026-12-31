import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RichText } from './rich-text';

describe('RichText', () => {
  it('shows a list with only links as documents, with where each one leads', () => {
    render(
      <RichText html='<p>Read:</p><ul><li><p><a href="https://www.example.org/plan.pdf">The plan</a></p></li></ul>' />,
    );
    expect(screen.getByRole('link', { name: 'The plan' })).toHaveAttribute(
      'href',
      'https://www.example.org/plan.pdf',
    );
    expect(screen.getByRole('listitem')).toHaveTextContent('pdfThe planexample.org');
  });

  it('leaves a list with other text as it is', () => {
    render(
      <RichText html='<ul><li><a href="https://example.org">Plan</a> of the board</li><li>Fee</li></ul>' />,
    );
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Plan of the board',
      'Fee',
    ]);
  });
});
