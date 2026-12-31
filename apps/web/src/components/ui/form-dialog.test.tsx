import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { FormDialog } from './form-dialog';

function open(onSubmit: () => unknown, disabled = false) {
  const onClose = vi.fn();
  render(
    <FormDialog
      title="Edit"
      submitLabel="Save"
      disabled={disabled}
      onSubmit={onSubmit}
      onClose={onClose}
    >
      <input aria-label="Name" />
    </FormDialog>,
  );
  const form = screen.getByLabelText('Name').closest('form');
  if (!form) throw new Error('There is no form');
  return { onClose, submit: () => fireEvent.submit(form) };
}

test('closes after it was saved', async () => {
  const { onClose, submit } = open(() => Promise.resolve());
  submit();
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

test('stays open and says so when saving failed', async () => {
  const { onClose, submit } = open(() => Promise.reject(new Error('No')));
  submit();
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('does not send or close while something is missing', () => {
  const onSubmit = vi.fn();
  const { onClose, submit } = open(onSubmit, true);
  submit();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});
