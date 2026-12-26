export const FUNNY_TEXTS = ['tabs', 'pointOfOrder', 'quorum', 'coffee', 'luggage'] as const;

/** What the hint says: words in the translation file, under `install.hint`. */
export type HintText =
  | `useful.${'assembly' | 'notifications' | 'oneTap' | 'ownWindow'}`
  | `funny.${(typeof FUNNY_TEXTS)[number]}`;

/** The reasons that are true for this device, the most important first. */
function usefulTexts(isAssemblyNear: boolean, needsItForNotifications: boolean): HintText[] {
  if (isAssemblyNear) return ['useful.assembly'];
  return [
    ...(needsItForNotifications ? (['useful.notifications'] as const) : []),
    'useful.oneTap',
    'useful.ownWindow',
  ];
}

/** A reason and a joke in turns, so that nobody gets two jokes in a row. */
export function hintText(
  turn: number,
  { isAssemblyNear = false, needsItForNotifications = false } = {},
): HintText {
  const round = Math.floor(turn / 2);
  if (turn % 2 === 1) return `funny.${FUNNY_TEXTS[round % FUNNY_TEXTS.length] ?? 'tabs'}`;
  const useful = usefulTexts(isAssemblyNear, needsItForNotifications);
  return useful[round % useful.length] ?? 'useful.oneTap';
}

/** After closing, the hint starts with a reason when it comes back. */
export const turnAfterClosing = (turn: number) => turn + 2 - (turn % 2);

const STORAGE_KEY = 'install-hint-turn';

export function readTurn(): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isSafeInteger(stored) && stored >= 0 ? stored : 0;
  } catch {
    return 0;
  }
}

export function saveTurn(turn: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(turn));
  } catch {
    // Storage is blocked: it starts with the first text again
  }
}
