// Service worker: makes Sheridan Central open offline and load faster. Built by vite-plugin-pwa (injectManifest).
//
// How each kind of request is handled:
//   - The app itself (index.html, JS, CSS, icons): precached by Vite's generated, hashed file list
//     (replaces the hand-kept SHELL list). Every page address opens the saved index.html, because the app uses #/ routes.
//   - Google Fonts:               show the cached copy now, refresh it in the background
//   - Public API data (GET /api/events*, /api/sources, no Authorization header): network first, last copy if offline.
//   - Anything sent WITH an Authorization header (real sign-in: the signed-in person's events with their saved hearts,
//     /api/me*, ...): never cached here. The worker cannot tell who is behind a token, so a copy could be shown to the next
//     person on the device. Signed-in data is kept offline by TanStack Query in IndexedDB instead (src/state/persist.js).
//   - Demo sign-in (X-User-Id header, local work only): still cached per user, including /api/me*, as before.
//   - Push messages: shown as a notification; tapping one opens the event (see the push handlers below).
//   - Everything else under /api (comments, notifications) and every
//     POST/PUT/PATCH/DELETE: never cached, always goes to the network.
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

// Bump VERSION when the API caching rules change, so old caches get cleaned up.
// (v1 was the old hand-written worker: it used shell-v1 and api-v1.)
const VERSION = 'v3';
const API_CACHE = `api-${VERSION}`;
const FONT_CACHE = 'fonts';

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api/] }));

// Event data, and (demo sign-in only) the demo student's saved events, activity, profile and subscriptions.
// Demo copies are stored per X-User-Id (see apiNetworkFirst). Notifications and anything that changes
// data are left out on purpose.
const CACHEABLE_API = /^\/api\/((events|sources)(\/|$)|me(\/(saves|activity|subscriptions))?\/?$)/;

// ---------- Push notifications (see lib/push.js on the server) ----------
// The server sends { title, body, url, tag }: a short line and a link, never emails or comment text.
self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() }; }
    event.waitUntil(self.registration.showNotification(data.title || 'Sheridan Central', {
        body: data.body || '',
        icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
        tag: data.tag,                       // same tag = replaces the earlier one instead of piling up
        data: { url: data.url || '/#/events' },
    }));
});

// A tap opens the event: reuse the open app window if there is one, otherwise open a new one
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/#/events', self.location.origin).href;
    event.waitUntil((async () => {
        const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
        const open = windows.find(w => new URL(w.url).origin === self.location.origin);
        if (open) { await open.focus(); if ('navigate' in open) return open.navigate(url); }
        return clients.openWindow(url);
    })());
});

// Remove what the old worker left behind (shell-v1, api-v1)
self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        for (const name of await caches.keys()) {
            if (name.startsWith('shell-') || (name.startsWith('api-') && name !== API_CACHE)) await caches.delete(name);
        }
    })());
});

registerRoute(
    ({ request, url }) => request.method === 'GET' && url.origin === self.location.origin && CACHEABLE_API.test(url.pathname)
        && !request.headers.has('Authorization'), // real sign-in: never cached here (see the top of this file)
    ({ request, url }) => apiNetworkFirst(request, url),
);

registerRoute(
    ({ request, url }) => request.method === 'GET' && (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'),
    ({ request }) => staleWhileRevalidate(request, FONT_CACHE),
);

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
