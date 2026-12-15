const FALLBACK_TIMEZONES = [
  'Europe/Brussels',
  'Europe/Amsterdam',
  'Europe/Athens',
  'Europe/Berlin',
  'Europe/Bucharest',
  'Europe/Budapest',
  'Europe/Copenhagen',
  'Europe/Dublin',
  'Europe/Helsinki',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Oslo',
  'Europe/Paris',
  'Europe/Prague',
  'Europe/Rome',
  'Europe/Stockholm',
  'Europe/Vienna',
  'Europe/Warsaw',
  'Europe/Zurich',
  'UTC',
];

export function getSupportedTimezones(): string[] {
  const intlWithSupported = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[];
  };
  if (typeof intlWithSupported.supportedValuesOf === 'function') {
    try {
      const list = intlWithSupported.supportedValuesOf('timeZone');
      if (list.length > 0) {
        return Array.from(new Set(['Europe/Brussels', 'UTC', ...list]));
      }
    } catch {
      // Fallback below
    }
  }
  return FALLBACK_TIMEZONES;
}
