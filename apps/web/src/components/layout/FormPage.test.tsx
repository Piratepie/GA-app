import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { FormPage } from './FormPage';

vi.mock('@/lib/usePageTitle', () => ({ usePageTitle: () => undefined }));

afterEach(cleanup);

function show(problem?: { text: string; section: string }) {
  const onSave = vi.fn(async (_data: FormData) => '/done');
  const form = (
    <ToastProvider>
      <FormPage
        title="New thing"
        back={{ to: '/', label: 'Things' }}
        submitLabel="Create"
        problem={problem}
        onSave={onSave}
        sections={[
          { id: 'first', label: 'First', content: <input aria-label="Name" name="name" /> },
          {
            id: 'second',
            label: 'Second',
            content: <input aria-label="Email" name="email" required />,
          },
        ]}
      />
    </ToastProvider>
  );
  render(
    <RouterProvider
      router={createMemoryRouter([
        { path: '/', element: form },
        { path: '/done', element: null },
      ])}
    />,
  );
  return onSave;
}
const isOpen = (name: string) =>
  screen.getByRole('tab', { name }).getAttribute('aria-selected') === 'true';

test('opens the part with the field that is not right', () => {
  const onSave = show();
  expect(isOpen('First')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  expect(isOpen('Second')).toBe(true);
  expect(onSave).not.toHaveBeenCalled();
});

test('saves the fields of every part, also those out of view', async () => {
  const onSave = show();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.org' } });
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(Object.fromEntries(onSave.mock.calls[0]?.[0] ?? [])).toEqual({
    name: 'Ada',
    email: 'a@example.org',
  });
});

test('shows a problem that the browser cannot see, with the part it is in', () => {
  const onSave = show({ text: 'Choose a person', section: 'second' });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.org' } });
  expect(screen.queryByText('Choose a person')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  expect(screen.getByText('Choose a person')).toBeTruthy();
  expect(isOpen('Second')).toBe(true);
  expect(onSave).not.toHaveBeenCalled();
});
