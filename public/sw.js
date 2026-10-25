// ============================================================
// JIIT Laundry PWA — Service Worker for Push Notifications
// File: public/sw.js
// ============================================================

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

//  Receive Push Notification (even when app is closed / killed)
self.addEventListener('push', (event) => {
    if (!event.data) return;

    let data = {};
    try {
        data = event.data.json();
    } catch {
        data = { title: 'JIIT Laundry Alert', body: event.data.text() };
    }

    const title = data.title || '🧺 JIIT Laundry';
    const options = {
        body: data.body || 'You have a new laundry update.',
        icon: '/logo.png',
        badge: '/logo.png',
        data: {
            url: data.url || '/',
        },
        vibrate: [100, 50, 100],
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

//  When student taps notification, open the app
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const urlToOpen = event.notification.data?.url || '/';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (let client of windowClients) {
                if (client.url.includes(urlToOpen) && 'focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(urlToOpen);
            }
        })
    );
});