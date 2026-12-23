import type { CategoryColor } from '@ga-app/shared';

export interface CategoryColorStyle {
  bg: string;
  fg: string;
  border: string;
}

/**
 * The ESN colours are exact. Black is the only text colour that is readable (WCAG 2.1 AA) on the
 * four bright ones; theme.test.ts checks it.
 */
export const CATEGORY_COLOR_STYLES: Record<CategoryColor, CategoryColorStyle> = {
  ESNcyan: { bg: '#00aeef', fg: '#000000', border: '#00aeef' },
  ESNdarkBlue: { bg: '#2e3192', fg: '#ffffff', border: '#2e3192' },
  ESNorange: { bg: '#f47b20', fg: '#000000', border: '#f47b20' },
  ESNpink: { bg: '#ec008c', fg: '#000000', border: '#ec008c' },
  ESNgreen: { bg: '#7ac143', fg: '#000000', border: '#7ac143' },
  medium: { bg: '#475569', fg: '#ffffff', border: '#334155' },
  light: { bg: '#e2e8f0', fg: '#0f172a', border: '#cbd5e1' },
  dark: { bg: '#1e293b', fg: '#ffffff', border: '#0f172a' },
  white: { bg: '#ffffff', fg: '#0f172a', border: '#94a3b8' },
};
