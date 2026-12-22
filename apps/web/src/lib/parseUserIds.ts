/** ESN usernames typed into one field, separated by commas, spaces or new lines. */
export function parseUserIds(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);
}
