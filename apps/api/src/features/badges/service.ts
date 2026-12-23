import {
  type BadgeDto,
  type BadgeProgressDto,
  type BadgeRuleInput,
  hasAdjustableGoal,
  isAutomaticBadgeId,
  type SaveBadgeInput,
  type UserBadgeDto,
} from '@ga-app/shared';
import { badgeGoal } from '../../core/badges/awarder.js';
import { iso } from '../../core/dates.js';
import { badRequest, notFound } from '../../core/errors.js';
import type { Badge } from '../../generated/prisma/client.js';
import type { BadgesRepository, UserBadgeRow } from './repository.js';

function imageUrl(badge: Badge): string {
  if (badge.isBuiltIn) return `/badges/${badge.id}.svg`;
  return badge.imageMediaId
    ? `/api/v1/media/images/${badge.imageMediaId}?thumb=true`
    : '/badges/NOT_FOUND.svg';
}

function toBadgeDto(badge: Badge): BadgeDto {
  return {
    id: badge.id,
    name: badge.name,
    description: badge.description,
    isBuiltIn: badge.isBuiltIn,
    imageMediaId: badge.imageMediaId,
    imageUrl: imageUrl(badge),
    automatic: isAutomaticBadgeId(badge.id)
      ? { isOn: badge.isAutomatic, goal: badgeGoal(badge.id, badge.goal) }
      : null,
  };
}

function toUserBadgeDto({ badge, earnedAt, firstSeenAt }: UserBadgeRow): UserBadgeDto {
  return {
    badgeId: badge.id,
    name: badge.name,
    description: badge.description,
    imageUrl: imageUrl(badge),
    earnedAt: iso(earnedAt),
    firstSeenAt: iso(firstSeenAt),
  };
}

export class BadgesService {
  constructor(private readonly repo: BadgesRepository) {}

  async list(): Promise<BadgeDto[]> {
    return (await this.repo.list()).map(toBadgeDto);
  }

  async create(input: SaveBadgeInput): Promise<BadgeDto> {
    await this.requireImage(input);
    return toBadgeDto(await this.repo.create(input));
  }

  async update(id: string, input: SaveBadgeInput): Promise<BadgeDto> {
    await this.requireCustom(id);
    await this.requireImage(input);
    return toBadgeDto(await this.repo.update(id, input));
  }

  /** Who already has the badge keeps it. */
  async setRule(id: string, input: BadgeRuleInput): Promise<BadgeDto> {
    if (!(await this.repo.find(id))) throw notFound('BADGE_NOT_FOUND', 'Badge not found');
    if (!isAutomaticBadgeId(id)) {
      throw badRequest('BADGE_NOT_AUTOMATIC', 'This badge can only be given by hand');
    }
    if (input.goal !== null && !hasAdjustableGoal(id)) {
      throw badRequest('BADGE_GOAL_FIXED', 'This badge is for the first time');
    }
    return toBadgeDto(await this.repo.setRule(id, input));
  }

  async progress(userId: string): Promise<BadgeProgressDto> {
    const open = (await this.repo.listOpen(userId)).map(({ id }) => id).filter(isAutomaticBadgeId);
    return {
      progress: await Promise.all(
        open.filter(hasAdjustableGoal).map(async (badgeId) => ({
          badgeId,
          count: await this.repo.countFor(badgeId, userId),
        })),
      ),
    };
  }

  async delete(id: string): Promise<void> {
    await this.requireCustom(id);
    await this.repo.delete(id);
  }

  async listEarned(userId: string): Promise<UserBadgeDto[]> {
    return (await this.repo.listEarned(userId.toLowerCase())).map(toUserBadgeDto);
  }

  async viewEarned(userId: string, badgeId: string): Promise<UserBadgeDto> {
    const earned = await this.repo.findEarned(userId.toLowerCase(), badgeId);
    if (!earned) throw notFound('BADGE_NOT_FOUND', 'This user does not have this badge');
    return toUserBadgeDto(earned);
  }

  /** What the owner calls. Administrators use `viewEarned`, which leaves the badge unseen. */
  async viewOwn(userId: string, badgeId: string): Promise<UserBadgeDto> {
    await this.repo.markSeen(userId, badgeId);
    return this.viewEarned(userId, badgeId);
  }

  async award(userId: string, badgeId: string): Promise<UserBadgeDto> {
    const id = userId.toLowerCase();
    if (!(await this.repo.userExists(id))) throw notFound('USER_NOT_FOUND', 'User not found');
    if (!(await this.repo.find(badgeId))) throw notFound('BADGE_NOT_FOUND', 'Badge not found');
    await this.repo.award(id, badgeId);
    return this.viewEarned(id, badgeId);
  }

  revoke(userId: string, badgeId: string): Promise<void> {
    return this.repo.revoke(userId.toLowerCase(), badgeId);
  }

  private async requireCustom(id: string): Promise<void> {
    const badge = await this.repo.find(id);
    if (!badge) throw notFound('BADGE_NOT_FOUND', 'Badge not found');
    if (badge.isBuiltIn) {
      throw badRequest('BUILT_IN_BADGE', 'Built-in badges cannot be changed or deleted');
    }
  }

  private async requireImage({ imageMediaId }: SaveBadgeInput): Promise<void> {
    if (imageMediaId && !(await this.repo.isImage(imageMediaId))) {
      throw badRequest('INVALID_IMAGE', 'The image does not exist');
    }
  }
}
