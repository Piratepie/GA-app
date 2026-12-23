// Shows notifications while the app is closed. The text comes from core/push in the API.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  // Browsers take the permission away when nothing is shown, so there is always something.
  let notification = { title: 'New notification', navigate: '/notifications' };
  try {
    notification = event.data.json().notification;
  } catch {
    // The page with notifications has it as well
  }
  const { title, body, tag, navigate } = notification;
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: Boolean(tag),
      icon: '/icon-192.png',
      data: { navigate },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.navigate ?? '/notifications', self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async ([open]) => {
      if (!open) return self.clients.openWindow(url.href);
      await open.focus();
      return open.navigate(url.href).catch(() => self.clients.openWindow(url.href));
    }),
  );
});
