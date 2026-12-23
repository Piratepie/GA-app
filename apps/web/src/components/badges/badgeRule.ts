import { type BadgeDto, isAutomaticBadgeId } from '@ga-app/shared';
import type { TFunction } from 'i18next';

/** What somebody has to do for a badge, or null when the team gives it by hand. */
export function badgeRule(t: TFunction, badge: BadgeDto): string | null {
  if (!badge.automatic?.isOn || !isAutomaticBadgeId(badge.id)) return null;
  return t(`badges.rules.${badge.id}`, { count: badge.automatic.goal });
}
