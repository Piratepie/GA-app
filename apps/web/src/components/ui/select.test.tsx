import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Select } from './select';

afterEach(cleanup);

function renderSelect(onChange = vi.fn()) {
  render(
    <Select
      aria-label="Colour"
      defaultValue="red"
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="red">Red</option>
      <option value="green">Green</option>
      <option value="grey" disabled>
        Grey
      </option>
      <option value="blue">Blue</option>
    </Select>,
  );
  return { field: screen.getByLabelText<HTMLSelectElement>('Colour'), onChange };
}

it('opens our own list with the keyboard and tells the form what was chosen', async () => {
  const { field, onChange } = renderSelect();
  field.focus();
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  const list = within(await screen.findByRole('listbox'));
  expect(list.getByRole('option', { name: 'Red' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(list.getByRole('option', { name: 'Green' }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith('green');
  expect(field.value).toBe('green');
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(document.activeElement).toBe(field);
});

it('goes through the list with the keys, past what cannot be chosen', async () => {
  const { field } = renderSelect();
  fireEvent.keyDown(field, { key: ' ' });
  const list = await screen.findByRole('listbox', { name: 'Colour' });
  within(list).getByRole('option', { name: 'Green' }).focus();
  fireEvent.keyDown(list, { key: 'ArrowDown' });
  expect(document.activeElement?.textContent).toBe('Blue');
  fireEvent.keyDown(list, { key: 'r' });
  expect(document.activeElement?.textContent).toBe('Red');
});
