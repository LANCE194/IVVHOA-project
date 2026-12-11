// Installable web app (Android "Install app", iPhone "Add to Home Screen").
// Nothing is cached: every page and API call goes to the server, so members
// and officers always see the live data. Only when the phone is offline does
// a page load fall back to a short "you're offline" screen.
const OFFLINE = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open('ivvhoa-offline-v1').then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});
