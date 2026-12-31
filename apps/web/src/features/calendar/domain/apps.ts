export const CalendarApp = { GOOGLE: 'GOOGLE', APPLE: 'APPLE', OUTLOOK: 'OUTLOOK' } as const;
export type CalendarApp = keyof typeof CalendarApp;

/** Where each calendar app adds an address. `webcal:` opens the one of the device. */
export function pageToAdd(app: CalendarApp, address: string, name: string): string {
  const webcal = address.replace(/^https?:/, 'webcal:');
  switch (app) {
    case CalendarApp.GOOGLE:
      return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
    case CalendarApp.APPLE:
      return webcal;
    case CalendarApp.OUTLOOK:
      return `https://outlook.office.com/calendar/0/addfromweb?${new URLSearchParams({ url: address, name })}`;
  }
}
