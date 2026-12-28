// JIIT Laundry PWA - Service Worker (Offline Basement Mode + Web Push)
// File: public/sw.js

const CACHE_NAME = 'jiit-basement-v1';

// Core shell assets to pre-cache for zero-network basement startup
const PRECACHE_ASSETS = [
    '/record',
    '/logo.png',
    '/badge-icon.png',
    '/manifest.json',
    '/laundry-slip-format.pdf',
];

// 1. Install Event: Cache core shell and activate immediately
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn('[SW] Pre-cache warning:', err);
            });
        }).then(() => self.skipWaiting())
    );
});

// 2. Activate Event: Clean up outdated caches & claim clients
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME) {
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// 3. Fetch Event: Smart Offline Caching for Basement Mode
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests and browser extensions
    if (request.method !== 'GET' || !url.protocol.startsWith('http')) {
        return;
    }

    // Never cache Supabase Auth or live REST API calls
    if (url.pathname.includes('/auth/v1') || url.pathname.includes('/rest/v1') || url.pathname.startsWith('/api/')) {
        return;
    }

    // Strategy A: Card Photos & Slip Images (Supabase Storage) -> Stale-While-Revalidate
    if (url.pathname.includes('/storage/v1/object/public/')) {
        event.respondWith(
            caches.open(CACHE_NAME).then(async (cache) => {
                const cachedResponse = await cache.match(request);
                const fetchPromise = fetch(request).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        cache.put(request, networkResponse.clone());
                    }
                    return networkResponse;
                }).catch(() => cachedResponse);

                return cachedResponse || fetchPromise;
            })
        );
        return;
    }

    // Strategy B: Page Navigation (e.g. /record) -> Network first, fallback to Cache
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const responseClone = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
                    }
                    return networkResponse;
                })
                .catch(async () => {
                    const cache = await caches.open(CACHE_NAME);
                    const cachedPage = await cache.match(request);
                    if (cachedPage) return cachedPage;

                    // Fallback to cached /record shell
                    const recordFallback = await cache.match('/record');
                    if (recordFallback) return recordFallback;

                    return new Response('Offline - JIIT Laundry Basement Mode', {
                        status: 503,
                        statusText: 'Service Unavailable',
                        headers: { 'Content-Type': 'text/plain' },
                    });
                })
        );
        return;
    }

    // Strategy C: Next.js static scripts, styles, fonts, and local assets -> Cache First with Network Fallback
    if (
        url.pathname.startsWith('/_next/static/') ||
        url.pathname.endsWith('.png') ||
        url.pathname.endsWith('.jpg') ||
        url.pathname.endsWith('.svg') ||
        url.pathname.endsWith('.ico') ||
        url.pathname.endsWith('.pdf')
    ) {
        event.respondWith(
            caches.match(request).then((cachedResponse) => {
                if (cachedResponse) return cachedResponse;

                return fetch(request).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const responseClone = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
                    }
                    return networkResponse;
                }).catch(() => new Response('', { status: 504, statusText: 'Offline' }));
            })
        );
    }
});

function getDefaultActionTitle(url) {
    if (typeof url !== 'string') return 'Open Laundry Card';
    if (url.includes('#noticeboard')) return 'Open Noticeboard';
    if (url.startsWith('/lost-found')) return 'View Lost & Found';
    if (url.startsWith('/report')) return 'View Reply';
    if (url.startsWith('/community')) return 'View Notice';
    if (url.startsWith('/profile')) return 'View Profile';
    return 'Open Laundry Card';
}
// 4. Web Push Notification Listener
self.addEventListener('push', (event) => {
    if (!event.data) return;

    let data = {};
    try {
        data = event.data.json();
    } catch {
        data = { title: 'JIIT Laundry Alert', body: event.data.text() };
    }

    const title = data.title || 'JIIT Laundry';
    const targetUrl = data.url || '/record';
    const uniqueTag = data.tag || `jiit-laundry-${Date.now()}`;
    const primaryActionTitle = data.actionTitle || getDefaultActionTitle(targetUrl);

    const options = {
        body: data.body || 'You have a new laundry update.',
        icon: data.icon || '/logo.png',
        badge: data.badge || '/badge-icon.png',
        tag: uniqueTag,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [300, 100, 400, 100, 400],
        timestamp: Date.now(),
        actions: [
            {
                action: 'open_app',
                title: primaryActionTitle,
            },
        ],
        data: {
            url: targetUrl,
        },
    };

    event.waitUntil(self.registration.showNotification(title, options));
});
// 5. Notification Click Handler: Focus or open the app
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const urlToOpen = event.notification.data?.url || '/record';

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
// 6. Client Message Listener (Welcome Notification on Opt-in)
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SHOW_WELCOME_NOTIFICATION') {
        const name = typeof event.data.name === 'string' ? event.data.name.trim() : '';
        const greeting = name ? `Hey ${name}, notifications are enabled! 🔔` : 'Notifications Enabled! 🔔';
        event.waitUntil(
            self.registration.showNotification(greeting, {
                body: 'You will now receive laundry day reminders and counter alerts.',
                icon: '/logo.png',
                badge: '/badge-icon.png',
                tag: `jiit-welcome-${Date.now()}`,
                renotify: true,
                requireInteraction: false,
                silent: false,
                vibrate: [200, 100, 200],
                timestamp: Date.now(),
                actions: [
                    {
                        action: 'open_app',
                        title: 'Open Laundry Card',
                    },
                ],
                data: { url: '/record' },
            })
        );
    }
});