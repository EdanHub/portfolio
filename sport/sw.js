/* Hors ligne et mises à jour : chaque version est copiée en entier, puis servie depuis cette copie. L'appli s'ouvre
   donc aussi vite sans réseau, et ne mélange jamais deux versions. Le numéro vient de version.js. */
importScripts('version.js');
const CACHE = 'surchauffe-' + APP, FONTS = 'surchauffe-polices';
const FILES = ['./', 'app.css', 'version.js', 'data.js', 'cardio.js', 'core.js', 'vault.js', 'track.js', 'coach.js', 'cycle.js', 'routines.js', 'moves.js', 'body.js', 'xp.js', 'charts.js', 'tour.js', 'start.js', 'cardioui.js', 'app.js', 'bodyworker.js', 'site.webmanifest', '../assets/icons/sport-icon-192.png?v=4'];
/* le numéro dans l'adresse évite de recevoir un ancien fichier gardé en route ; un seul échec annule toute l'installation */
const grab = (c, f) => fetch(f + (f.includes('?') ? '&' : '?') + 'maj=' + APP, { cache: 'reload' }).then(r => { if (!r.ok) throw new Error(f); return c.put(f, r); });
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => grab(c, f)))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('surchauffe-') && k !== CACHE && k !== FONTS && k !== 'surchauffe-corps').map(k => caches.delete(k))))
  .then(() => self.clients.claim()).then(() => self.clients.matchAll()).then(cs => cs.forEach(c => c.postMessage({ app: APP })))));
self.addEventListener('message', e => { if (e.data === 'version' && e.source) e.source.postMessage({ app: APP }); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })))); return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).catch(() => e.request.mode === 'navigate' ? c.match('./') : Response.error()))));
});
/* toucher une notification ramène l'appli au premier plan */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
