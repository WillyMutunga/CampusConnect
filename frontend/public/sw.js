/* CampusConnect Service Worker — Background Web Push & PWA Support */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'CampusConnect',
    body: 'You have a new academic notification.',
    tag: 'campus-general',
    kind: 'message',
    urgent: false,
    url: '/'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
      });

      const hasFocusedClient = windowClients.some(
        (client) => client.focused && client.visibilityState === 'visible'
      );

      // Always notify any open client so it can play sound chime if enabled
      for (const client of windowClients) {
        client.postMessage({
          type: 'CAMPUS_PUSH_RECEIVED',
          payload
        });
      }

      // Skip OS popup only if user is actively focused inside CampusConnect right now (except test/urgent alerts)
      if (hasFocusedClient && payload.kind !== 'test' && !payload.urgent) {
        return;
      }

      await self.registration.showNotification(payload.title || 'CampusConnect', {
        body: payload.body || '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: payload.tag || 'campus-notification',
        renotify: true,
        silent: false,
        timestamp: Date.now(),
        requireInteraction: Boolean(payload.urgent || payload.kind === 'gate'),
        vibrate: payload.urgent ? [250, 100, 250, 100, 300] : [200, 80, 200],
        actions: [{ action: 'open', title: 'Open Chat' }],
        data: {
          url: payload.url || '/',
          target_type: payload.target_type || null,
          target_id: payload.target_id || null
        }
      });

      if ('setAppBadge' in self.navigator) {
        try {
          await self.navigator.setAppBadge();
        } catch {
          // ignore unsupported badge calls
        }
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/';

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
      });

      for (const client of windowClients) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'CAMPUS_OPEN_TARGET',
            target_type: data.target_type,
            target_id: data.target_id,
            url: targetUrl
          });
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
