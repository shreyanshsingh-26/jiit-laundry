/* eslint-disable no-restricted-globals */

// JIIT Laundry PWA - Service Worker for Push Notifications
// File: public/sw.js

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

// Receive push notification (even when app is closed)
self.addEventListener('push', (event) => {
    if (!event.data) return;

    let data = {};
    try {
        data = event.data.json();
    } catch {
        data = { title: 'JIIT Laundry Alert', body: event.data.text() };
    }

    const title = data.title || 'JIIT Laundry';
    // Use an epoch-based tag so every new 2 PM alert triggers a fresh heads-up interrupt
    const uniqueTag = data.tag || `jiit-laundry-${Date.now()}`;

    const options = {
        body: data.body || 'You have a new laundry update.',
        icon: '/logo.png',
        tag: uniqueTag,
        // renotify: true forces the phone to buzz and interrupt even if an older alert exists
        renotify: true,
        // requireInteraction tells Android this is an urgent task that requires attention
        requireInteraction: true,
        // silent: false explicitly demands an audible and tactile alert from the OS
        silent: false,
        // Distinct alert vibration pulse (Buzz - Pause - Long Buzz - Pause - Buzz)
        vibrate: [300, 100, 400, 100, 400],
        timestamp: Date.now(),
        // Action buttons often trigger Android to elevate the notification into a heads-up banner
        actions: [
            {
                action: 'open_app',
                title: 'Open Laundry Card'
            }
        ],
        data: {
            url: data.url || '/profile',
        },
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

// When student taps notification or action button, open and focus the app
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