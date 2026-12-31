import { expect, it } from 'vitest';
import { pageToAdd } from './apps';

const ADDRESS = 'https://ga.example.org/calendar/abc.ics';

it('opens each calendar app where it adds an address', () => {
  expect(pageToAdd('GOOGLE', ADDRESS, 'GA')).toBe(
    'https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fga.example.org%2Fcalendar%2Fabc.ics',
  );
  expect(pageToAdd('APPLE', ADDRESS, 'GA')).toBe('webcal://ga.example.org/calendar/abc.ics');
  expect(new URL(pageToAdd('OUTLOOK', ADDRESS, 'GA')).searchParams.get('url')).toBe(ADDRESS);
});
