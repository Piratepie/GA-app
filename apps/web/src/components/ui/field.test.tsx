import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Field } from './field';
import { Input } from './input';

it('announces the hint of the right control without replacing its validation message', () => {
  render(
    <>
      <Field id="date" label="First day" hint="Use the local date of the assembly.">
        <Input id="date" aria-describedby="date-error" aria-invalid />
        <p id="date-error">Choose a date in the future.</p>
      </Field>
      <Field id="title" label="Title" hint="Use the official name.">
        <Input id="title" />
      </Field>
    </>,
  );
  expect(screen.getByRole('textbox', { name: 'First day' })).toHaveAccessibleDescription(
    'Choose a date in the future. Use the local date of the assembly.',
  );
  expect(screen.getByRole('textbox', { name: 'Title' })).toHaveAccessibleDescription(
    'Use the official name.',
  );
});
