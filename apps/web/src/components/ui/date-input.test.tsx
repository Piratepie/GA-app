import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Input } from './input';

afterEach(cleanup);

it('fills in the day that somebody chooses, as if it was typed', () => {
  const onChange = vi.fn();
  render(
    <Input aria-label="First day" type="date" defaultValue="2027-05-01" onChange={onChange} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Choose from a calendar' }));
  fireEvent.click(screen.getByRole('button', { name: /May 12, 2027/ }));
  expect(screen.getByLabelText<HTMLInputElement>('First day').value).toBe('2027-05-12');
  expect(onChange).toHaveBeenCalledOnce();
});

it('keeps the time when the day changes, and refuses days before the first one', () => {
  render(
    <Input
      aria-label="Opens at"
      type="datetime-local"
      min="2027-05-10T00:00"
      defaultValue="2027-05-20T13:35"
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Choose from a calendar' }));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /May 9, 2027/ }).disabled).toBe(
    true,
  );
  fireEvent.click(screen.getByRole('button', { name: /May 12, 2027/ }));
  expect(screen.getByLabelText<HTMLInputElement>('Opens at').value).toBe('2027-05-12T13:35');
});
