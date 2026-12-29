import type { DelegationDto } from '@ga-app/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { DelegationCells } from './DelegationCells';

const unsigned: DelegationDto = {
  id: 'registration',
  organisation: { id: 'nl', code: 'NL', name: 'Netherlands' },
  status: 'SUBMITTED',
  delegates: [],
  votingDelegate: null,
  proxyOrganisation: null,
  proxyPerson: null,
  voter: null,
  problem: null,
  document: null,
  isToSign: true,
  statement: 'I sign this.',
  signedBy: null,
  signedAt: null,
  proxyAcceptedBy: null,
  proxyAcceptedAt: null,
  canAnswerProxy: false,
  reviewNote: null,
  submittedBy: null,
  submittedAt: '2027-01-01T12:00:00.000Z',
  updatedAt: '2027-01-01T12:00:00.000Z',
  canEdit: true,
};

it('lets a legal representative who is also in the team sign, but not confirm it yet', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter>
          <DelegationCells delegation={unsigned} eventId="event" canManage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Netherlands' }));
  expect(screen.getByRole('button', { name: 'Sign: Netherlands' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send back: Netherlands' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Confirm: Netherlands' })).toBeNull();
});
