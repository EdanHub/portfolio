/* Hors ligne : le réseau d'abord (toujours la dernière version), la copie locale sinon.
   Les polices ne changent pas : copie locale d'abord. */
const CACHE = 'surchauffe-3';
const FILES = ['./', 'app.css', 'data.js', 'core.js', 'track.js', 'coach.js', 'moves.js', 'body.js', 'xp.js', 'charts.js', 'app.js', 'site.webmanifest', '../assets/icons/sport-icon-192.png?v=4'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('surchauffe-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const keep = r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; };
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(keep))); return; }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
/* toucher une notification ramène l'appli au premier plan */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
