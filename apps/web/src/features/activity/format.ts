/** `gaRules.noticeDays` becomes "Ga rules: notice days"; a question from a ballot stays as it is. */
export function fieldName(field: string): string {
  if (/[^\w.]/.test(field)) return field;
  const words = field
    .replaceAll('.', ': ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const isTimestamp = (value: string | number): value is string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value);
