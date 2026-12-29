import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { expect, test } from 'vitest';
import { usePageTab } from './usePageTab';

const TABS = [{ id: 'one' }, { id: 'two' }];

function at(address: string) {
  return renderHook(
    () => {
      const [tab, open] = usePageTab(TABS);
      return { tab, open, search: useLocation().search };
    },
    {
      wrapper: ({ children }) => <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>,
    },
  ).result;
}

test('keeps the open tab in the address, except the first one', () => {
  const result = at('/page');
  expect(result.current.tab).toBe('one');
  act(() => result.current.open('two'));
  expect(result.current).toMatchObject({ tab: 'two', search: '?tab=two' });
  act(() => result.current.open('one'));
  expect(result.current).toMatchObject({ tab: 'one', search: '' });
});

test('opens the first tab when the address names one that does not exist', () => {
  expect(at('/page?tab=gone').current.tab).toBe('one');
});
