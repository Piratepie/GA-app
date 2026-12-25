import { RoleMappingSchema, resolveAppRoles } from '@ga-app/shared';
import type {
  AppConfiguration,
  Prisma,
  PrismaClient,
  User,
} from '../../generated/prisma/client.js';

/** ESN Accounts tells the roles only at login, so rights from a role need a recent one. */
const LOGIN_VALID_FOR_MS = 30 * 24 * 60 * 60_000;

type TeamSettings = Pick<AppConfiguration, 'gaCtAreAdministrators' | 'roleMapping'>;

/**
 * Whether somebody is an administrator as a member of the GA Chairing Team. This is worked out each
 * time and never stored, so that it ends together with the role. The team is independent from the
 * International Board (Internal Rules 5.6) and nobody can be in both (Statutes 51.2): when ESN
 * Accounts still says both, the board counts.
 */
export function isAdminThroughTeam(
  user: Pick<User, 'roles' | 'isBanned'>,
  config: TeamSettings | null,
): boolean {
  if (!config?.gaCtAreAdministrators || user.isBanned) return false;
  const roles = resolveAppRoles(user.roles, RoleMappingSchema.safeParse(config.roleMapping).data);
  return roles.includes('INTERNATIONAL_GA_CT') && !roles.includes('INTERNATIONAL_BOARD');
}

export function isLoginTooOldForTeam(user: Pick<User, 'lastLoginAt'>, now: Date): boolean {
  return !user.lastLoginAt || now.getTime() - user.lastLoginAt.getTime() > LOGIN_VALID_FOR_MS;
}

/** Ids of everybody who administers the app now, by name or through the team. */
export async function findAdministrators(prisma: PrismaClient): Promise<string[]> {
  const byName = await prisma.user.findMany({
    where: { isAdmin: true, isBanned: false },
    select: { id: true },
  });
  return [...byName.map(({ id }) => id), ...(await findTeamAdministrators(prisma))];
}

/** Ids of the administrators who were not added by name. */
export async function findTeamAdministrators(
  prisma: PrismaClient | Prisma.TransactionClient,
): Promise<string[]> {
  const config = await prisma.appConfiguration.findUnique({
    where: { id: 1 },
    select: { gaCtAreAdministrators: true, roleMapping: true },
  });
  if (!config?.gaCtAreAdministrators) return [];
  const now = new Date();
  const users = await prisma.user.findMany({
    where: { isAdmin: false, isBanned: false, roles: { isEmpty: false } },
    select: { id: true, roles: true, isBanned: true, lastLoginAt: true },
    orderBy: { id: 'asc' },
  });
  return users
    .filter((user) => isAdminThroughTeam(user, config) && !isLoginTooOldForTeam(user, now))
    .map(({ id }) => id);
}
