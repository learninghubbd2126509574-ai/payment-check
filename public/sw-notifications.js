// Notification click, Web Push, and periodic background sync handlers
// imported into the generated PWA Service Worker.

self.addEventListener('push', function (event) {
  let payload = {
    title: 'Unity Earning · নতুন নাম্বার এসেছে!',
    body: 'অ্যাপ খুলে নতুন নাম্বারটি দেখে কপি করুন।',
    tag: 'unity-earning-push',
    data: { url: '/', target: 'member' },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: (parsed.notification && parsed.notification.title) || parsed.title || payload.title,
        body: (parsed.notification && parsed.notification.body) || parsed.body || payload.body,
        tag: parsed.tag || payload.tag,
        data: {
          url: '/',
          ...(parsed.data || {}),
        },
      };
    } catch (_err) {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag,
      vibrate: [200, 100, 200],
      data: payload.data,
    })
  );
});

self.addEventListener('periodicsync', function (event) {
  if (event.tag === 'unity-earning-bg-sync') {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then(function (clientList) {
          clientList.forEach(function (client) {
            if (client && client.postMessage) {
              client.postMessage({ type: 'UNITY_BG_SYNC_TICK' });
            }
          });
        })
    );
  }
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client && 'focus' in client) {
            if (client.postMessage && event.notification.data) {
              client.postMessage({
                type: 'UNITY_NOTIFICATION_CLICK',
                data: event.notification.data,
              });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
