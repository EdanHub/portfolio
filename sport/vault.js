/* Copies de sécurité automatiques, dans une base séparée de la sauvegarde principale.
   Une par jour d'utilisation (7 gardées), plus une avant chaque mise à jour et chaque restauration (3 de chaque).
   Si la base n'est pas disponible, tout continue sans copie. */
'use strict';
const Vault = (() => {
  const KEEP = { day: 7, update: 3, restore: 3 };
  let db = null, last = '';
  const open = () => db || (db = new Promise((ok, no) => {
    const q = indexedDB.open('surchauffe', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('copies', { keyPath: 'k' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
  }).catch(e => { db = null; throw e; }));
  const run = (mode, f) => open().then(d => new Promise((ok, no) => { const tx = d.transaction('copies', mode), r = f(tx.objectStore('copies')); tx.oncomplete = () => ok(r && r.result); tx.onerror = tx.onabort = () => no(tx.error); }));
  const list = () => run('readonly', s => s.getAll()).then(l => l.sort((a, b) => b.at - a.at)).catch(() => []);
  /* le texte est figé tout de suite : la base répond plus tard, quand S a pu changer */
  async function put(kind, k, s) {
    const c = { k, kind, at: Date.now(), n: (s.sessions || []).length, xp: +s.xp || 0, data: JSON.stringify(s) };
    try { await run('readwrite', st => st.put(c)); const old = (await list()).filter(x => x.kind === kind).slice(KEEP[kind]); if (old.length) await run('readwrite', st => { old.forEach(x => st.delete(x.k)); }); return true; } catch (e) { console.warn(e); return false; }
  }
  return {
    list,
    keep: (kind, s) => put(kind, kind + Date.now(), s),
    /* appelé à chaque enregistrement ; n'écrit que si une séance ou le jour a changé */
    daily(s) { if (!s.setup) return; const sig = [iso(), s.sessions.length, s.xp, s.prof.kg].join(); if (sig === last) return; last = sig; put('day', 'day' + iso(), s); },
    latest: () => list().then(l => l[0] || null),
    clear: () => { last = ''; return run('readwrite', s => s.clear()).catch(() => {}); }
  };
})();
