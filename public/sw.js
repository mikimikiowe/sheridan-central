// Service worker: makes Sheridan Central open offline and load faster.
//
// How each kind of request is handled:
//   - Pages (the app shell):      network first, cached copy if offline
//   - Our own JS/CSS/icons:       show the cached copy now, refresh it in the background
//   - Google Fonts:               same as above
//   - GET /api/events*, /api/sources, /api/me, /api/me/saves, /api/me/activity,
//     /api/me/subscriptions: network first, last copy if offline
//                                 (kept separately for each signed-in user, and cleared on sign out)
//   - Everything else under /api (comments, notifications) and every
//     POST/PUT/PATCH/DELETE: never cached, always goes to the network.
//
// Bump VERSION when you change the SHELL list so old caches get cleaned up.
const VERSION = 'v1';
const SHELL_CACHE = `shell-${VERSION}`;
const API_CACHE = `api-${VERSION}`;

const SHELL = [
    '/',
    '/manifest.webmanifest',
    '/styles/tokens.css',
    '/styles/app.css',
    '/js/main.js',
    '/js/api.js',
    '/js/dom.js',
    '/js/format.js',
    '/js/state.js',
    '/js/components/avatars.js',
    '/js/components/dialog.js',
    '/js/components/eventCard.js',
    '/js/components/header.js',
    '/js/components/notifications.js',
    '/js/components/poster.js',
    '/js/components/saveToggle.js',
    '/js/components/switch.js',
    '/js/components/tabBar.js',
    '/js/components/toast.js',
    '/js/screens/activity.js',
    '/js/screens/detail.js',
    '/js/screens/discussion.js',
    '/js/screens/feed.js',
    '/js/screens/profile.js',
    '/js/screens/saved.js',
    '/js/screens/settings.js',
    '/js/screens/signin.js',
    '/js/screens/subscribed.js',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/apple-touch-icon.png',
];

// Event data plus the signed-in student's own saved events, activity, profile and subscriptions.
// All of it is stored per user (see apiNetworkFirst). Notifications and anything that changes
// data are left out on purpose.
const CACHEABLE_API = /^\/api\/((events|sources)(\/|$)|me(\/(saves|activity|subscriptions))?\/?$)/;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keep = [SHELL_CACHE, API_CACHE, 'fonts'];
        for (const name of await caches.keys()) {
            if (!keep.includes(name)) await caches.delete(name);
        }
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return; // saves, comments, etc. go straight to the network

    const url = new URL(request.url);

    if (url.origin === self.location.origin) {
        if (url.pathname.startsWith('/api')) {
            if (CACHEABLE_API.test(url.pathname)) event.respondWith(apiNetworkFirst(request, url));
            return; // other /api calls are not handled here, so the browser fetches them normally
        }
        if (request.mode === 'navigate') {
            event.respondWith(pageNetworkFirst(request));
            return;
        }
        event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
        return;
    }

    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(staleWhileRevalidate(request, 'fonts'));
    }
});

// Open pages: try the network, fall back to the saved app shell. The app uses #/ routes,
// so one saved copy of "/" is enough for every screen.
async function pageNetworkFirst(request) {
    const cache = await caches.open(SHELL_CACHE);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put('/', response.clone());
        return response;
    } catch {
        return (await cache.match('/')) || Response.error();
    }
}

// Show what we have right away, and update it for next time
async function staleWhileRevalidate(request, cacheName) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    const refresh = fetch(request)
        .then(response => {
            if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
            return response;
        })
        .catch(() => null);
    return cached || (await refresh) || Response.error();
}

// Event lists: always try fresh data first, so a save or new comment count shows up.
// The saved copy is keyed by user, so one student never sees another's "saved" hearts.
async function apiNetworkFirst(request, url) {
    const cache = await caches.open(API_CACHE);
    const userId = request.headers.get('X-User-Id') || 'anon';
    const key = new Request(`${url.pathname}${url.search}${url.search ? '&' : '?'}__user=${encodeURIComponent(userId)}`);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put(key, response.clone());
        return response;
    } catch {
        return (await cache.match(key)) || Response.error();
    }
}
