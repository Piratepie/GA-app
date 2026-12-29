import { SESSION_PERMISSIONS, type SessionPermission } from '@ga-app/shared';
import { expect, it } from 'vitest';
import { canExportVoters, canInVote, roleInVote, VotingAction, VotingRole } from './access';

const withPermissions = (...myPermissions: SessionPermission[]) => ({ myPermissions });

it('has an action for every permission of a vote', () => {
  expect(Object.values(VotingAction).toSorted()).toEqual(SESSION_PERMISSIONS.toSorted());
});

it.each([
  [VotingRole.Member, []],
  [VotingRole.Auditor, [VotingAction.LookInto]],
  [VotingRole.Helper, [VotingAction.CheckIn]],
  [VotingRole.Helper, [VotingAction.LookInto, VotingAction.Publish]],
  [VotingRole.Scrutineer, SESSION_PERMISSIONS],
])('names somebody %s with the permissions %j', (role, permissions) => {
  expect(roleInVote(withPermissions(...permissions), false)).toBe(role);
});

it('names an administrator first, who can do everything too', () => {
  expect(roleInVote(withPermissions(...SESSION_PERMISSIONS), true)).toBe(VotingRole.Admin);
});

it('lets an auditor look and download, and change nothing', () => {
  const auditor = withPermissions(VotingAction.LookInto);
  expect(canExportVoters(auditor)).toBe(true);
  expect(Object.values(VotingAction).filter((action) => canInVote(auditor, action))).toEqual([
    VotingAction.LookInto,
  ]);
});
