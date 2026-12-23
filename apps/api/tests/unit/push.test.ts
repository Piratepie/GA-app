import fs from 'node:fs';
import { NOTIFICATION_EVENTS, type NotificationEvent } from '@ga-app/shared';
import { describe, expect, it } from 'vitest';
import { isPushService } from '../../src/core/push/services.js';
import { PUSH_TEXTS } from '../../src/core/push/texts.js';

describe('Notifications on phones', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('sends to %s', (endpoint) => expect(isPushService(endpoint)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/abc',
    'https://fcm.googleapis.com:8443/abc',
    'https://fcm.googleapis.com@localhost/abc',
    'https://evilpush.apple.com.example.org/abc',
    'https://notfcm.googleapis.com/abc',
    'https://127.0.0.1/abc',
    'postgres',
  ])('never calls %s', (endpoint) => expect(isPushService(endpoint)).toBe(false));

  it('uses the same words as the app', () => {
    const file = new URL('../../../web/src/locales/en/translation.json', import.meta.url);
    const { events } = JSON.parse(fs.readFileSync(file, 'utf8')).notifications;
    for (const event of Object.keys(NOTIFICATION_EVENTS) as NotificationEvent[]) {
      const [group = '', name = ''] = event.split('.');
      expect(PUSH_TEXTS[event]).toBe(events[group][name] ?? events[group][`${name}_one`]);
    }
  });
});
