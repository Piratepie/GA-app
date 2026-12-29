import { act, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { useUrlFilter } from './useUrlFilter';

const at = (address: string) =>
  renderHook(() => useUrlFilter({ search: '', year: '', page: '1' }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>,
  }).result;

test('another filter starts at the first page again', () => {
  const result = at('/list?year=2025&page=3');
  expect(result.current[0]).toEqual({ search: '', year: '2025', page: '3' });
  act(() => result.current[1]({ search: 'budget' }));
  expect(result.current[0]).toEqual({ search: 'budget', year: '2025', page: '1' });
});

test('another page keeps the filters', () => {
  const result = at('/list?year=2025');
  act(() => result.current[1]({ page: '2' }));
  expect(result.current[0]).toEqual({ search: '', year: '2025', page: '2' });
});
