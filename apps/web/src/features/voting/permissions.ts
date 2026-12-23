import type { VotingSessionDto } from '@ga-app/shared';

/** What the current user may do in this session, decided by the server. */
export function sessionRights(session: VotingSessionDto) {
  const has = (permission: VotingSessionDto['myPermissions'][number]) =>
    session.myPermissions.includes(permission);
  return {
    canSetUp: has('voting.setup'),
    canRun: has('voting.run'),
    canCheckIn: has('voting.checkin'),
    canChangeSeats: has('voting.seats'),
    canPublish: has('voting.publish'),
    /** The download also has e-mail and IP addresses. */
    canExportVoters: has('voting.setup') || has('voting.view'),
    /** Before they are published; a roll call shows its helpers who is present anyway. */
    canSeeResults:
      session.resultsPublished ||
      session.type === 'ROLL_CALL' ||
      has('voting.view') ||
      has('voting.run') ||
      has('voting.publish'),
  };
}
