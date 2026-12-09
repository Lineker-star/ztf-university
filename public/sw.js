/* ZTF University — service worker.
 * Pages are fetched network-first, so every change published in the admin
 * shows up immediately in the installed app (no reinstall). Hashed static
 * assets are cached for speed; an offline page is shown when there is no network.
 */
const VERSION = 'ztf-v1';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const OFFLINE = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(STATIC).then(c => c.addAll([OFFLINE, '/icon-192.png', '/images/logo.png'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

// Only public, localized pages and static assets are handled; everything else goes straight to the network.
const PUBLIC_PAGE = /^\/(en|fr|es|de|pt|zh|ar|ko|nl|ru)(\/|$)/;
const ASSET = /^\/(_next\/static|images)\/|^\/[\w.-]+\.(png|ico|svg|webp)$/;

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: network first, fall back to the last copy, then the offline page.
  if (req.mode === 'navigate' && PUBLIC_PAGE.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        const preload = await event.preloadResponse;
        const res = preload || await fetch(req);
        if (res.ok && res.type === 'basic' && !res.redirected) {
          const copy = res.clone();
          caches.open(PAGES).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      } catch {
        return (await caches.match(req)) || (await caches.match(OFFLINE)) || Response.error();
      }
    })());
    return;
  }

  // Immutable build assets & images: cache first, refresh in the background.
  if (ASSET.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC);
      const hit = await cache.match(req);
      const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit);
      return hit || net;
    })());
  }
});
