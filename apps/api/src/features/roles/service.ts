import {
  MEMBERSHIP_BADGE_IDS,
  type PermissionRoleDto,
  type SavePermissionRoleInput,
  sessionPart,
  toPermissionSet,
  USER_ROLES,
  type VotingRolesDto,
} from '@ga-app/shared';
import type { BadgeAwarder } from '../../core/badges/awarder.js';
import { fullName } from '../../core/db/users.js';
import { conflict, notFound } from '../../core/errors.js';
import type { RealtimeHub } from '../../core/realtime/hub.js';
import type { RoleRow, RolesRepository } from './repository.js';

function toDto(row: RoleRow): PermissionRoleDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    permissions: [...toPermissionSet(row.permissions)],
    esnRoles: USER_ROLES.filter((role) => row.esnRoles.includes(role)),
    members: row.members.map(({ user }) => ({ id: user.id, name: fullName(user) || user.id })),
  };
}

export class RolesService {
  constructor(
    private readonly repo: RolesRepository,
    private readonly realtime: RealtimeHub,
    private readonly badges: BadgeAwarder,
  ) {}

  async list(): Promise<PermissionRoleDto[]> {
    return (await this.repo.list()).map(toDto);
  }

  async listForVoting(): Promise<VotingRolesDto> {
    const roles = (await this.repo.list()).map(({ id, name, permissions }) => ({
      id,
      name,
      permissions: sessionPart(toPermissionSet(permissions)),
    }));
    return { roles: roles.filter((role) => role.permissions.length > 0) };
  }

  async save(id: string | null, input: SavePermissionRoleInput): Promise<PermissionRoleDto> {
    if (id && !(await this.repo.exists(id))) throw roleNotFound();
    const row = await this.repo.save(id, input);
    if (!row) throw conflict('ROLE_NAME_TAKEN', 'There is already a role with this name');
    for (const { userId } of row.members) {
      await this.badges.awardIfEligible(userId, ...MEMBERSHIP_BADGE_IDS);
    }
    this.tellEverybody();
    return toDto(row);
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repo.delete(id))) throw roleNotFound();
    this.tellEverybody();
  }

  /** Buttons appear and disappear at once. The server checks every request anyway. */
  private tellEverybody(): void {
    this.realtime.broadcastByPrefix('user:', 'user.updated', {});
  }
}

function roleNotFound() {
  return notFound('ROLE_NOT_FOUND', 'Role not found');
}
