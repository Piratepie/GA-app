import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { SuggestInput } from './suggest-input';

afterEach(cleanup);

it('finds a suggestion by its label, and leaves the rest of the form reachable', async () => {
  render(
    <>
      <SuggestInput
        aria-label="Member"
        suggestions={[{ value: 'nora', label: 'Nora Delegate' }, { value: 'marco' }]}
      />
      <button type="button">Save</button>
    </>,
  );
  const field = screen.getByRole<HTMLInputElement>('combobox', { name: 'Member' });
  await userEvent.type(field, 'deleg');
  expect(screen.getAllByRole('option')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  await userEvent.click(screen.getByRole('option', { name: 'Nora Delegate' }));
  expect(field.value).toBe('nora');

  await userEvent.clear(field);
  await userEvent.type(field, 'mar{ArrowDown}{Enter}');
  expect(field.value).toBe('marco');

  await userEvent.type(field, '{Backspace}');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.queryByRole('listbox')).toBeNull();
});
