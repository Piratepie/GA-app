import { randomUUID } from 'node:crypto';
import {
  assertWcagAA,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  signOut,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

test.describe('Tier 1 — F42: Phone notifications', () => {
  test('T1-F42-01: A delegate switches notifications on for a phone, gets one, opens it and signs out @m6 @ui @wcag', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
    await context.grantPermissions(['notifications'], { origin: e2eEnv.baseUrl });
    // A real subscription needs Google. This address does not exist, so nothing leaves the server.
    await context.addInitScript(
      ({ endpoint }) => {
        const KEY = 'e2e-push-subscription';
        const subscription = {
          endpoint,
          toJSON: () => ({
            endpoint,
            keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) },
          }),
          unsubscribe: async () => {
            localStorage.removeItem(KEY);
            return true;
          },
        };
        Object.assign(PushManager.prototype, {
          getSubscription: async () => (localStorage.getItem(KEY) ? subscription : null),
          subscribe: async () => {
            localStorage.setItem(KEY, 'on');
            return subscription;
          },
        });
      },
      { endpoint: `https://e2e-${randomUUID()}.push.apple.com/device` },
    );
    try {
      const phone = await context.newPage();
      await loginAs(phone, PERSONAS.delegateNL.id);
      await phone.goto(`${e2eEnv.baseUrl}/notifications`);
      const settings = phone.getByRole('button', { name: 'Notification settings' });
      const preferences = phone.getByRole('dialog', { name: 'Notification settings' });
      await settings.click();
      const device = preferences.getByRole('switch', { name: 'Notify me on this device' });
      await expect(device).not.toBeChecked();
      await device.click();
      await expect(device).toBeEnabled();
      await expect(device).toBeChecked();
      const privacy = preferences.getByRole('button', { name: 'Push notification privacy' });
      await privacy.click();
      await expect(phone.getByRole('dialog', { name: 'Push notification privacy' })).toBeVisible();
      await phone.keyboard.press('Escape');
      await expect(privacy).toBeFocused();
      await assertWcagAA(phone, 'Notifications with this device');
      await phone.reload();
      await settings.click();
      await expect(device).toBeChecked();
      await phone.keyboard.press('Escape');
      await expect(preferences).toBeHidden();

      // What the server sends, delivered by the browser instead of by Google.
      const cdp = await context.newCDPSession(phone);
      const registered = new Promise<string>((resolve) => {
        cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
          const [registration] = registrations;
          if (registration) resolve(registration.registrationId);
        });
      });
      await cdp.send('ServiceWorker.enable');
      const [worker] = context.serviceWorkers();
      if (!worker) throw new Error('The service worker does not run');
      // Chrome drops a notification when somebody asks for the list while it is being shown,
      // so the test asks only after that.
      const isShown = await worker.evaluateHandle(() => {
        const { registration } = globalThis as unknown as {
          registration: ServiceWorkerRegistration;
        };
        const show = registration.showNotification.bind(registration);
        const state = { done: false };
        registration.showNotification = async (...args) => {
          await show(...args);
          state.done = true;
        };
        return state;
      });
      await cdp.send('ServiceWorker.deliverPushMessage', {
        origin: e2eEnv.baseUrl,
        registrationId: await registered,
        data: JSON.stringify({
          web_push: 8030,
          notification: {
            title: 'Voting opened',
            body: 'Budget',
            navigate: `${e2eEnv.baseUrl}/voting`,
            tag: 'voting.opened:1',
          },
        }),
      });
      const shown = () =>
        phone.evaluate(async () => {
          const registration = await navigator.serviceWorker.ready;
          const notifications = await registration.getNotifications();
          return notifications.map(({ title, body }) => ({ title, body }));
        });
      await expect.poll(() => isShown.evaluate(({ done }) => done)).toBe(true);
      expect(await shown()).toEqual([{ title: 'Voting opened', body: 'Budget' }]);

      // A test cannot tap a notification of the system, so this sends the tap to the app.
      await worker.evaluate(async () => {
        const scope = globalThis as unknown as {
          registration: ServiceWorkerRegistration;
          WindowClient: { prototype: { focus: () => Promise<void> } };
          NotificationEvent: new (type: string, init: { notification?: Notification }) => Event;
        };
        // Only a real tap may bring a window to the front.
        scope.WindowClient.prototype.focus = async () => undefined;
        const [notification] = await scope.registration.getNotifications();
        globalThis.dispatchEvent(
          new scope.NotificationEvent('notificationclick', { notification }),
        );
      });
      await phone.waitForURL('**/voting');
      expect(await shown()).toEqual([]);

      const removed = phone.waitForResponse('**/api/v1/notifications/push/remove');
      // Behind the name, because on a phone the button took the room of the name of the app
      await expect(phone.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
      await signOut(phone);
      expect((await removed).status()).toBe(200);
    } finally {
      await context.close();
    }
  });
});
