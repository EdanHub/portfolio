// Hors ligne : l'application, puis les tuiles de carte déjà consultées.
const APP='cueillette-app-4a6e1b15',TUILES='cueillette-tuiles',MAX=2500;
const FICHIERS=['./','index.html','manifest.webmanifest','icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(FICHIERS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('cueillette-app-')&&x!==APP).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
let compte=0;
async function tuile(req){const c=await caches.open(TUILES),d=await c.match(req.url);if(d)return d;
  const r=await fetch(req);if(r.ok&&r.type!=='opaque'){await c.put(req.url,r.clone()).catch(()=>{});if(++compte%100===0){const k=await c.keys();await Promise.all(k.slice(0,Math.max(0,k.length-MAX)).map(x=>c.delete(x)))}}return r}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  if(u.pathname.startsWith('/elevation-tiles-prod/')||u.hostname==='data.geopf.fr'&&(u.pathname==='/wmts'||u.pathname==='/wfs/ows'&&u.search.includes('TYPENAMES=BDTOPO_V3')))return e.respondWith(tuile(e.request));
  if(u.origin===location.origin)e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(APP).then(c=>c.put(e.request,k)))}return r}).catch(async()=>await caches.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?caches.match('index.html'):Response.error())))});
