/* eslint-disable no-restricted-globals */

// JIIT Laundry PWA - Service Worker for Push Notifications
// File: public/sw.js

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

// Receive push notification (even when app is closed or killed)
self.addEventListener('push', (event) => {
    if (!event.data) return;

    let data = {};
    try {
        data = event.data.json();
    } catch {
        data = { title: 'JIIT Laundry Alert', body: event.data.text() };
    }

    const title = data.title || 'JIIT Laundry';
    const uniqueTag = data.tag || `jiit-laundry-${Date.now()}`;

    const options = {
        body: data.body || 'You have a new laundry update.',
        icon: data.icon || '/logo.png',
        tag: uniqueTag,
        // renotify: true forces Android to buzz, ring, and show a heads-up banner
        renotify: true,
        // requireInteraction keeps the alert visible on the screen until dismissed
        requireInteraction: true,
        data: {
            url: data.url || '/',
        },
        vibrate: [200, 100, 200],
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

// When student taps notification, open or focus the app
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const urlToOpen = event.notification.data?.url || '/';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if (client.url.includes(self.location.origin) && 'focus' in client) {
                    client.navigate(urlToOpen);
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(urlToOpen);
            }
        })
    );
});