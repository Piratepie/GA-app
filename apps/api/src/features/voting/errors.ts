import { conflict, notFound } from '../../core/errors.js';

export const sessionNotFound = () =>
  notFound('VOTING_SESSION_NOT_FOUND', 'Voting session not found');
export const ticketNotFound = () => notFound('TICKET_NOT_FOUND', 'Voting seat not found');
export const alreadyVoted = () => conflict('ALREADY_VOTED', 'This seat has already voted');
