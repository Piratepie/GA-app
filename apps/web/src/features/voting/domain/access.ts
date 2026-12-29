import {
  SESSION_PERMISSIONS,
  type SessionPermission,
  type VotingSessionDto,
  type VotingSessionSummaryDto,
  VotingSessionType,
} from '@ga-app/shared';

/** What somebody can do in one vote. The server decides who may, for each vote. */
export const VotingAction = {
  LookInto: 'voting.view',
  SetUp: 'voting.setup',
  Run: 'voting.run',
  CheckIn: 'voting.checkin',
  ChangeSeats: 'voting.seats',
  Publish: 'voting.publish',
} as const satisfies Record<string, SessionPermission>;

/** What somebody is in one vote. Only for the words on the page: buttons depend on an action. */
export const VotingRole = {
  Admin: 'ADMIN',
  Scrutineer: 'SCRUTINEER',
  Helper: 'HELPER',
  Auditor: 'AUDITOR',
  Member: 'MEMBER',
} as const;
export type VotingRole = (typeof VotingRole)[keyof typeof VotingRole];

type Access = Pick<VotingSessionSummaryDto, 'myPermissions'>;

export const canInVote = ({ myPermissions }: Access, action: SessionPermission) =>
  myPermissions.includes(action);

export function roleInVote({ myPermissions }: Access, isAdmin: boolean): VotingRole {
  if (isAdmin) return VotingRole.Admin;
  if (myPermissions.length === 0) return VotingRole.Member;
  if (myPermissions.length === SESSION_PERMISSIONS.length) return VotingRole.Scrutineer;
  return myPermissions.every((action) => action === VotingAction.LookInto)
    ? VotingRole.Auditor
    : VotingRole.Helper;
}

/** The download also has e-mail and IP addresses. */
export const canExportVoters = (session: Access) =>
  canInVote(session, VotingAction.SetUp) || canInVote(session, VotingAction.LookInto);

/** Before they are published; a roll call shows its helpers who is present anyway. */
export const canSeeResults = (session: VotingSessionDto) =>
  session.resultsPublished ||
  session.type === VotingSessionType.ROLL_CALL ||
  [VotingAction.LookInto, VotingAction.Run, VotingAction.Publish].some((action) =>
    canInVote(session, action),
  );
