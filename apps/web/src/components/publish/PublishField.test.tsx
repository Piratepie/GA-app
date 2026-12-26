import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PublishField } from './PublishField';

vi.mock('@/lib/PublicConfigContext', () => ({
  usePublicConfig: () => ({ config: { timezone: 'Europe/Brussels' } }),
}));

const PUBLISHED = '2027-05-01T10:00:00.000Z';

function show(value: string | null, isPublished: boolean) {
  const onChange = vi.fn();
  render(<PublishField id="p" value={value} isPublished={isPublished} onChange={onChange} />);
  const choice = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
  return {
    choice,
    choose: (mode: string) => {
      fireEvent.change(choice, { target: { value: mode } });
      return onChange.mock.lastCall?.[0];
    },
  };
}

describe('PublishField', () => {
  it('leaves the time of publishing at once to the server', () => {
    expect(show(null, false).choose('now')).toBe('now');
  });

  it('believes the server, and not the clock of this device, about what is public', () => {
    vi.useFakeTimers({ now: new Date('2027-05-01T09:00:00.000Z') });
    const { choice, choose } = show(PUBLISHED, true);
    vi.useRealTimers();
    expect(choice.value).toBe('now');
    choose('draft');
    // It keeps its original publication time
    expect(choose('now')).toBe(PUBLISHED);
  });

  it('publishes a draft that a colleague published while this form was open', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <PublishField id="p" value={null} isPublished={false} onChange={onChange} />,
    );
    rerender(<PublishField id="p" value={null} isPublished={true} onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'now' } });
    expect(onChange).toHaveBeenLastCalledWith('now');
  });

  it('shows a planned moment', () => {
    expect(show(PUBLISHED, false).choice.value).toBe('date');
  });
});
