import { useSyncExternalStore } from 'react';

export const THEME_CHOICES = ['auto', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

/**
 * Light, dark or the same as the device. Kept in the browser and not in the account, because a phone
 * in a dark hall and a laptop at a desk can differ, and because it also has to work before signing in.
 * public/theme.js applies it first when a page loads.
 */
const STORAGE_KEY = 'theme';
const deviceDark = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
let choice = readChoice();

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return THEME_CHOICES.find((option) => option === stored) ?? 'auto';
  } catch {
    return 'auto';
  }
}

const isDark = () => choice === 'dark' || (choice === 'auto' && deviceDark.matches);

function update() {
  document.documentElement.classList.toggle('dark', isDark());
  for (const listener of listeners) listener();
}

export function setThemeChoice(next: ThemeChoice) {
  choice = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage is blocked: the choice lasts until the page is loaded again
  }
  update();
}

deviceDark.addEventListener('change', update);
// Another tab changed it. The key is null when all storage was cleared.
window.addEventListener('storage', ({ key }) => {
  if (key !== STORAGE_KEY && key !== null) return;
  choice = readChoice();
  update();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme() {
  return {
    choice: useSyncExternalStore(subscribe, () => choice),
    isDark: useSyncExternalStore(subscribe, isDark),
  };
}
