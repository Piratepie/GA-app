import { useSyncExternalStore } from 'react';

const THEME_CHOICES = ['auto', 'light', 'dark'] as const;
type ThemeChoice = (typeof THEME_CHOICES)[number];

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

/** To the other one. Back to what the device shows means that the app follows the device again. */
export function toggleTheme() {
  const next = !isDark();
  choice = next === deviceDark.matches ? 'auto' : next ? 'dark' : 'light';
  try {
    localStorage.setItem(STORAGE_KEY, choice);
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

export const useIsDark = () => useSyncExternalStore(subscribe, isDark);
