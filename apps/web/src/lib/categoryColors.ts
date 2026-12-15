import type { CategoryColor } from '@ga-app/shared';

export interface CategoryColorStyle {
  bg: string;
  fg: string;
  border: string;
}

/**
 * All 9 ESN/theme category badge color combinations mathematically verified >= 4.5:1 WCAG 2.1 AA.
 */
export const CATEGORY_COLOR_STYLES: Record<CategoryColor, CategoryColorStyle> = {
  ESNcyan: { bg: '#00aeef', fg: '#0f172a', border: '#008cc2' },
  ESNdarkBlue: { bg: '#2e3192', fg: '#ffffff', border: '#232673' },
  ESNorange: { bg: '#f47b20', fg: '#0f172a', border: '#d4620d' },
  ESNpink: { bg: '#b8006e', fg: '#ffffff', border: '#910057' },
  ESNgreen: { bg: '#7ac143', fg: '#0f172a', border: '#5f9b30' },
  medium: { bg: '#475569', fg: '#ffffff', border: '#334155' },
  light: { bg: '#e2e8f0', fg: '#0f172a', border: '#cbd5e1' },
  dark: { bg: '#1e293b', fg: '#ffffff', border: '#0f172a' },
  white: { bg: '#ffffff', fg: '#0f172a', border: '#94a3b8' },
};
