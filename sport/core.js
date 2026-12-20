/* Règles de l'application, sans affichage : données, générateur de séances, série, XP, quêtes, rappels.
   Tout est enregistré dans ce navigateur (localStorage), rien n'est envoyé. */
'use strict';
const LANG = (() => {
  const q = /[?&]lang=(fr|en)\b/.exec(location.search); let s = null;
  try { if (q) localStorage.setItem('lang', q[1]); s = localStorage.getItem('lang'); } catch (e) { /* stockage bloqué */ }
  return s === 'fr' || s === 'en' ? s : q ? q[1] : /^fr\b/i.test(navigator.language || 'fr') ? 'fr' : 'en';
})();
document.documentElement.lang = LANG;
/* tous les textes s'écrivent par paires : t(français, anglais) */
/* en français, l'espace avant : ; ! ? % ne doit jamais passer à la ligne */
const glue = s => typeof s === 'string' ? s.replace(/ ([:;!?%])/g, '\u00a0$1') : s;
const t = (fr, en) => LANG === 'en' ? en : glue(fr);
const tr = pair => LANG === 'en' ? pair[1] : glue(pair[0]);
const nb = n => Math.round(n).toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR');
const kg = n => n.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 1 });
const pl = (n, one, many) => `${nb(n)} ${n > 1 || (LANG === 'en' && n === 0) ? many : one}`;

/* ---------- Dates (jours locaux au format AAAA-MM-JJ) ---------- */
let clock = () => new Date();
const iso = (d = clock()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const weekday = s => day(s).getDay();                              /* 0 = dimanche */
const monday = s => addDays(s, -((weekday(s) + 6) % 7));
const DAYS = [['dimanche', 'Sunday'], ['lundi', 'Monday'], ['mardi', 'Tuesday'], ['mercredi', 'Wednesday'], ['jeudi', 'Thursday'], ['vendredi', 'Friday'], ['samedi', 'Saturday']];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const dayName = s => s === iso() ? t('aujourd’hui', 'today') : s === addDays(iso(), 1) ? t('demain', 'tomorrow') : tr(DAYS[weekday(s)]);

/* ---------- Données ---------- */
/* Pour qu'une mise à jour ne perde jamais rien :
   - nouveau champ : le mettre dans blank(), adopt() le complète dans les anciennes sauvegardes ;
   - champ qui change de forme : augmenter SAVE et ajouter la conversion dans STEPS ;
   - exercice renommé : l'ajouter dans RENAMED. Un exercice inconnu est mis de côté, pas effacé. */
const KEY = 'surchauffe.v1', SAVE = 2;                              /* KEY ne change jamais */
const STEPS = { 1: () => {} };                                       /* n : convertit la forme n vers n + 1, sur place */
const RENAMED = {};                                                  /* ancien identifiant : nouveau */
const was = id => RENAMED[id] || id;
function migrate(d) { if (!d || typeof d !== 'object') throw new Error('sauvegarde illisible'); for (let v = +d.v || 1; v < SAVE; v++) { STEPS[v](d); d.v = v + 1; } return d; }
const blank = () => ({
  v: SAVE, setup: false, xp: 0, app: 0, out: { d: null, n: 0 },      /* app : dernière version vue ; out : dernière sauvegarde hors du téléphone */
  seen: {}, skip: {},                                                /* tutoriels déjà vus ; évolutions refusées, jusqu'à une date */
  prof: { eq: [], places: {}, place: 'home', auto: true, lvl: 1, goal: 'muscle', min: 45, days: [1, 3, 5], hour: '18:30', sound: true, kg: 0, cm: 0, sex: '', fat: null, bones: true, veins: true, skin: true, kgs: [], fatRef: null, sport: '', warm: false, cool: false },
  streak: { n: 0, best: 0, shields: 0, fuel: 0, eval: null },
  tests: [], testing: null,                                          /* tests de départ ; test en cours */
  paused: false, sessions: [], plan: null, active: null, contracts: {}, badges: {}, notice: null,
  cardio: Cardio.blank(),                                            /* plan cardio et séance cardio en cours */
  goals: [], won: [], noGoal: {}, feel: null, pain: {}, light: null, rests: {}          /* objectifs, forme du jour, douleurs, semaine légère, repos */
});
let S = blank();
/* renvoie false s'il n'y a rien à lire ; une sauvegarde illisible est gardée à part, jamais écrasée */
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); if (!raw) return false; const d = JSON.parse(raw); if (d && d.setup && ((+d.v || 1) < SAVE || (d.app || 0) < APP)) Vault.keep('update', d); S = adopt(migrate(d)); return true; }
  catch (e) { console.error(e); try { if (raw) localStorage.setItem(KEY + '.illisible', raw); } catch (x) { /* plus de place */ } S = blank(); return false; }
}
/* complète un enregistrement ancien ou importé, et écarte ce qui n'est pas lisible */
function adopt(d) {
  const b = blank(); if (!d || typeof d !== 'object') return b;
  const s = Object.assign(b, d); s.prof = Object.assign(blank().prof, d.prof); s.streak = Object.assign(blank().streak, d.streak);
  s.prof.eq = (s.prof.eq || []).filter(e => EQUIP[e]); if (!PLACES[s.prof.place]) s.prof.place = 'home';
  s.prof.places = Object.fromEntries(Object.entries(Object.assign({}, s.prof.places)).filter(([k, l]) => PLACES[k] && Array.isArray(l)).map(([k, l]) => [k, l.filter(e => EQUIP[e])])); s.prof.places[s.prof.place] = s.prof.eq; s.prof.auto = s.prof.auto !== false;
  s.skip = Object.assign({}, d.skip); s.seen = d.seen ? Object.assign({}, d.seen) : Array.isArray(d.sessions) && d.sessions.length ? { home: 1, run: 1, rest: 1 } : {}; s.prof.days = (s.prof.days || []).map(Number).filter(n => n >= 0 && n < 7);
  s.sessions = (Array.isArray(d.sessions) ? d.sessions : []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Array.isArray(x.ex))
    .map(x => Object.assign({}, x, { dur: +x.dur || 0, xp: +x.xp || 0, at: +x.at || +day(x.date), prs: (x.prs || []).map(was) }, x.cardio ? { cardio: Cardio.clean(x.cardio) } : {}, sortOut([...x.ex, ...(x.aside || [])])));
  const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d), dated = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(x => isDay(x[0])));
  s.prof.kg = +s.prof.kg || 0; s.prof.cm = +s.prof.cm || 0; if (!['m', 'f'].includes(s.prof.sex)) s.prof.sex = '';
  if (![0, 1, 2, 3, 4].includes(s.prof.fat)) s.prof.fat = null; if (!SPORTS[s.prof.sport]) s.prof.sport = ''; s.prof.bones = s.prof.bones !== false; s.prof.veins = s.prof.veins !== false; s.prof.skin = s.prof.skin !== false; s.cardio = Cardio.adopt(d.cardio);
  /* pesées : [jour, kg] ; repère de corpulence : le poids au moment où elle a été choisie */
  s.prof.kgs = (Array.isArray(s.prof.kgs) ? s.prof.kgs : []).filter(x => Array.isArray(x) && isDay(x[0]) && +x[1] >= 30 && +x[1] <= 250).map(x => [x[0], +x[1]]).slice(-400);
  const r = s.prof.fatRef; s.prof.fatRef = r && +r.kg >= 30 && [0, 1, 2, 3, 4].includes(r.f) ? { kg: +r.kg, f: r.f } : s.prof.kg && s.prof.fat !== null ? { kg: s.prof.kg, f: s.prof.fat } : null;
  s.tests = (Array.isArray(d.tests) ? d.tests : []).filter(x => x && isDay(x.d)).map(x => Object.assign({}, x, { pushId: x.pushId === 'pushup' ? 'pushup' : 'incpushup' })); s.testing = d.testing && typeof d.testing === 'object' && d.testing.v ? d.testing : null;
  s.out = Object.assign(blank().out, d.out); s.app = +s.app || 0;
  s.goals = (Array.isArray(d.goals) ? d.goals : []).map(g => g && Object.assign(g, { id: was(g.id) })).filter(g => g && EXO[g.id] && isDay(g.start) && isDay(g.end) && g.r > 0); s.noGoal = Object.assign({}, d.noGoal); s.won = (Array.isArray(d.won) ? d.won : []).map(g => g && Object.assign(g, { id: was(g.id) })).filter(g => g && EXO[g.id] && isDay(g.at)); s.rests = dated(d.rests);
  s.pain = Object.fromEntries(Object.entries(Object.assign({}, d.pain)).filter(([z, x]) => ZONES[z] && isDay(x))); s.light = isDay(d.light) ? d.light : null; s.feel = d.feel && FEEL[d.feel.v] ? d.feel : null;
  /* on ne retire que les exercices disparus, le reste du programme et de la séance en cours est gardé */
  const known = l => (Array.isArray(l) ? l : []).filter(i => i && EXO[was(i.ex)]).map(i => Object.assign(i, { ex: was(i.ex) }));
  if (s.plan) { const p = s.plan; p.days = (Array.isArray(p.days) ? p.days : []).map(x => Object.assign({}, x, { items: known(x && x.items) })).filter(x => x.items.length); p.muscles = (p.muscles || ALL).filter(m => MUSCLE[m]); p.eq = Array.isArray(p.eq) ? p.eq : s.prof.eq; p.block = +p.block || 0; p.tried = Object.assign({}, p.tried); p.log = Array.isArray(p.log) ? p.log : []; p.hist = (Array.isArray(p.hist) ? p.hist : []).filter(h => h && isDay(h.at) && isDay(h.end) && Array.isArray(h.n)); p.sig = p.sig || [s.prof.days.length, s.prof.min, s.prof.lvl].join('/');
    if (!p.at) { const l = (Array.isArray(d.sessions) ? d.sessions : []).filter(x => x && x.date).map(x => x.date).sort(); p.at = l.filter(x => x >= addDays(iso(), -28))[0] || iso(); } p.daysAt = p.daysAt || addDays(iso(), -28);
    p.days.forEach(x => x.items.forEach(i => { if (i.o && !EXO[was(i.o)]) { delete i.o; delete i.keep; } })); if (p.days.length) p.idx = (+p.idx || 0) % p.days.length; else s.plan = null; }
  if (s.active) { const a = s.active; a.items = known(a.items).filter(i => Array.isArray(i.log)); if (a.items.length) a.cur = Math.max(0, Math.min(+a.cur || 0, a.items.length - 1)); else s.active = null; }
  s.xp = +s.xp || 0; return s;
}
/* f : reps qu'il restait en réserve, absent si non noté */
const cleanSet = k => { const s = Object.assign({}, k, { w: +k.w || 0, r: +k.r || 0 }); if (!(k.f >= 0 && k.f <= 4)) delete s.f; return s; };
/* exercices connus d'un côté, inconnus de cette version de l'autre (aside) */
function sortOut(l) { const ex = [], aside = []; l.forEach(e => { if (!e) return; const id = was(e.id); if (EXO[id]) ex.push({ id, sets: (e.sets || []).map(cleanSet) }); else aside.push(e); }); return { ex, aside: aside.length ? aside : undefined }; }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); Vault.daily(S); return true; } catch (e) { console.error(e); return false; }
}

/* ---------- Générateur de séances ---------- */
const GOALS = {
  force:     { n: ['Force', 'Strength'], d: ['4 à 6 reps lourdes, repos longs', '4 to 6 heavy reps, long rests'], lo: 4, hi: 6, rest: 150, work: 30 },
  muscle:    { n: ['Muscle', 'Muscle'], d: ['8 à 12 reps, repos moyens', '8 to 12 reps, medium rests'], lo: 8, hi: 12, rest: 90, work: 40 },
  endurance: { n: ['Endurance', 'Endurance'], d: ['15 à 20 reps, repos courts', '15 to 20 reps, short rests'], lo: 15, hi: 20, rest: 45, work: 50 }
};
const LEVELS = [['Débutant', 'Beginner'], ['Intermédiaire', 'Intermediate'], ['Avancé', 'Advanced']];
const LOADED = new Set(['db', 'bar', 'kb', 'cable', 'machine']);
const isLoaded = e => e.eq.some(q => LOADED.has(q));
const usable = e => e.lvl <= S.prof.lvl && e.eq.every(q => S.prof.eq.includes(q));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function prescribe(e, sets) {
  const L = S.prof.lvl - 1;
  if (e.k === 'flex') { const r = e.dyn ? (e.side ? 50 : 40) : e.side ? 60 : 30; return { ex: e.id, sets: Math.min(sets, 2), lo: r, hi: r, rest: 10 }; }
  /* explosif : peu de reps, toutes à fond, et un vrai repos */
  if (e.k === 'plyo') { const r = e.u === 's' ? e.side ? [20, 30, 40][L] : [15, 20, 25][L] : [5, 6, 8][L]; return { ex: e.id, sets: Math.min(sets, 4), lo: r, hi: r + (e.u === 's' ? 5 : 2), rest: [60, 60, 75, 120][e.imp] }; }
  /* la fourchette du bloc en cours ; au poids du corps on ne descend jamais sous celle de l'objectif */
  const g = GOALS[S.prof.goal], z = blockAt(), own = isLoaded(e) || z.lo >= g.lo; let lo = own ? z.lo : g.lo, hi = own ? z.hi : g.hi; const rest = g.rest * (own ? z.k : 1);
  if (e.u === 's') { [lo, hi] = S.prof.lvl > 1 ? [40, 60] : [25, 40]; }
  else if (!isLoaded(e) && S.prof.goal === 'force') { lo = 6; hi = 10; }
  return { ex: e.id, sets, lo, hi, rest: Math.max(30, Math.round(rest * (e.comp ? 1 : 0.7) / 15) * 15) };
}
const itemTime = i => i.sets * ((EXO[i.ex].u === 's' ? i.hi : EXO[i.ex].k ? 20 : GOALS[S.prof.goal].work) + i.rest) + (isFlex(i.ex) ? 5 : 60);
/* 4 minutes d'installation et d'échauffement libre, 1 seule si l'échauffement est guidé, aucune pour des étirements */
const estimate = items => Math.max(1, Math.round(((!items.some(i => !isFlex(i.ex)) ? 0 : items.some(i => i.aux === 'warm') ? 60 : 240) + items.reduce((s, i) => s + itemTime(i), 0)) / 60));
/* Choisit les exercices un par un : d'abord les muscles demandés encore découverts, puis les mouvements
   qui en travaillent plusieurs, en variant par rapport à la dernière séance. */
function generate(muscles, { min = S.prof.min, seed = Date.now(), keep = null, avoid = null, used = null } = {}) {
  const M = new Set(muscles), rand = rng(seed), recent = new Set((worked().pop() || { ex: [] }).ex.map(e => e.id));
  const pool = LIFTS.filter(e => usable(e) && e.p.some(m => M.has(m)) && !hurts(e.id)), big = heavy();
  const need = {}; M.forEach(m => { need[m] = 1 + MUSCLE[m].big / 10; });
  weakSpots().forEach(x => { if (need[x.m]) need[x.m] += 0.8; });      /* les points faibles passent devant */
  if (!analysed()) testFocus().forEach(m => { if (need[m]) need[m] += 0.6; });
  const covered = new Set(), items = [], perEx = S.prof.lvl === 3 ? 4 : 3, budget = min * 60, maxEx = Math.min(8, M.size * 3);
  let time = 240;
  while (items.length < maxEx && pool.length) {
    let best = null, bs = -1e9;
    pool.forEach(e => {
      const prim = e.p.filter(m => M.has(m)); let s = rand() * 0.9;
      prim.forEach(m => { s += need[m] + (covered.has(m) ? 0 : 2); }); e.s.forEach(m => { if (M.has(m)) s += 0.35 * need[m]; });
      s -= (e.p.length - prim.length) * 0.5; if (e.comp) s += items.length < 3 ? 0.9 : 0.2; if (isLoaded(e)) s += 1; if (e.eq.includes('pullup')) s += 0.6; if (keep && keep.has(e.id)) s += 2.4; else if (recent.has(e.id)) s -= 1.1; if (avoid && avoid.has(e.id)) s -= 1.8; if (big && HARD_ON_JOINTS.has(e.id)) s -= 3;
      /* le test dit que ce geste ne passerait que quelques fois : une variante plus facile passe devant */
      const r = fromTest(e); if (r && r < 5 && e.u === 'r' && !keep) s -= r < 4 ? 3 : 1; if (used && used.has(e.id)) s -= 0.9;
      if (s > bs) { bs = s; best = e; }
    });
    const it = prescribe(best, perEx);
    if (items.length && time + itemTime(it) > budget + 60) break;
    items.push(it); time += itemTime(it); pool.splice(pool.indexOf(best), 1);
    best.p.forEach(m => { covered.add(m); if (need[m]) need[m] -= 1; }); best.s.forEach(m => { if (need[m]) need[m] -= 0.35; });
  }
  const spare = () => items.find(i => i.sets < 5 && time + itemTime(i) / i.sets <= budget);
  for (let i = spare(); i; i = spare()) { time -= itemTime(i); i.sets++; time += itemTime(i); items.push(items.splice(items.indexOf(i), 1)[0]); }
  const rank = i => (EXO[i.ex].comp ? 100 : 0) + Math.max(...EXO[i.ex].p.filter(m => M.has(m)).map(m => MUSCLE[m].big));
  items.sort((a, b) => rank(b) - rank(a));
  return { items, missing: [...M].filter(m => !covered.has(m)) };
}
/* autres exercices possibles pour le même muscle */
function swaps(id, taken = []) {
  const e = EXO[id];
  return EXOS.filter(x => x.k === e.k && x.id !== id && !taken.includes(x.id) && usable(x) && jumpOk(x) && x.p.some(m => e.p.includes(m)) && (e.k !== 'flex' || x.dyn === e.dyn))
    .sort((a, b) => b.p.filter(m => e.p.includes(m)).length - a.p.filter(m => e.p.includes(m)).length || isLoaded(b) - isLoaded(a));
}
const ALL = Object.keys(MUSCLE);
const bySide = (...s) => ALL.filter(m => s.includes(MUSCLE[m].side));
const PRESETS = {
  full: [['Corps entier', 'Full body'], ALL], upper: [['Haut du corps', 'Upper body'], bySide('push', 'pull')], lower: [['Bas du corps', 'Lower body'], bySide('legs')],
  push: [['Poussée', 'Push'], bySide('push')], pull: [['Tirage', 'Pull'], bySide('pull')], legs: [['Jambes et centre', 'Legs and core'], bySide('legs', 'core')], core: [['Centre', 'Core'], bySide('core')]
};
function sessionName(muscles) {
  const k = [...muscles].sort().join(); const p = Object.values(PRESETS).find(([, m]) => [...m].sort().join() === k);
  const some = muscles.slice(0, muscles.length > 3 ? 2 : 3);
  return p ? p[0] : [0, 1].map(i => some.map((m, j) => j ? MUSCLE[m].n[i].toLowerCase() : MUSCLE[m].n[i]).join(', ') + (muscles.length > some.length ? ` +${muscles.length - some.length}` : ''));
}
/* keep, avoid : exercices à reprendre ou à changer ; next : bloc suivant, sinon le bloc en cours continue */
function buildPlan(muscles, { keep, avoid, next } = {}) {
  const old = S.plan, at = old && !next ? old.at : iso(), closed = old && next ? closedBlocks(old) : [], block = old ? (old.block || 0) + (next ? 1 : 0) : 0; if (old) old.block = block;
  const n = Math.max(1, S.prof.days.length), want = new Set(muscles);
  const split = S.prof.lvl === 1 && n <= 3 ? Array(n).fill('full')
    : { 1: ['full'], 2: ['upper', 'legs'], 3: ['push', 'pull', 'legs'], 4: ['upper', 'legs', 'upper', 'legs'], 5: ['push', 'pull', 'legs', 'upper', 'legs'], 6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'], 7: ['push', 'pull', 'legs', 'core', 'push', 'pull', 'legs'] }[n];
  let days = split.map(k => ({ n: PRESETS[k][0], m: PRESETS[k][1].filter(m => want.has(m)) })).filter(d => d.m.length);
  /* l'échauffement et les étirements guidés sont compris dans la durée demandée */
  const base = days.length, seed = Date.now(), min = Math.max(16, S.prof.min - (S.prof.cool ? 4 : 0));
  while (days.length < n) days.push(days[days.length % base]);
  const used = new Set();                                              /* un peu de variété d'un jour à l'autre de la semaine */
  days = days.map((d, i) => { const full = PRESETS.full[0] === d.n && want.size < ALL.length; return { n: full ? sessionName(d.m) : d.n, m: d.m, items: generate(d.m, { min, seed: seed + i * 7919, keep, avoid, used }).items.map(x => { used.add(x.ex); return x; }) }; });
  addJumps(days);
  S.plan = { days, idx: old ? old.idx % days.length : 0, muscles: [...want], eq: S.prof.eq.slice(), sig: planSig(), block, at, daysAt: old && old.daysAt || iso(), tried: next || !old ? {} : old.tried, log: old && old.log || [], hist: old ? next ? closed : old.hist || [] : [], setAt: old && old.setAt, autoAt: old && old.autoAt }; save();
}

/* ---------- Charges et records ---------- */
const lastSets = id => { for (let i = S.sessions.length - 1; i >= 0; i--) { if (S.sessions[i].test) continue; const e = S.sessions[i].ex.find(x => x.id === id && x.sets.length); if (e) return e.sets; } return null; };

const power = (e, s) => isLoaded(e) ? s.w * (1 + Math.min(s.r, 30) / 30) : s.r;      /* charge maximale estimée, ou reps */
function bestOf(id, sessions = S.sessions) { if (EXO[id].k) return null; let      /* ni sauts ni étirements : la qualité y compte plus que le nombre */ b = 0, set = null; sessions.forEach(s => s.ex.forEach(x => { if (x.id === id) x.sets.forEach(k => { const p = power(EXO[id], k); if (p > b) { b = p; set = k; } }); })); return set && { p: b, set }; }
const setText = (id, s) => { const e = EXO[id]; return e.u === 's' ? `${s.r} s` : isLoaded(e) && s.w ? `${kg(s.w)}\u00a0kg × ${s.r}`.replace(/ /g, '\u00a0') : `${s.r} reps`; };

/* ---------- Chaleur : fatigue récente de chaque muscle, qui retombe en 2 à 3 jours ---------- */
/* un étirement ne compte pas comme un effort, un saut pour une demi-série */
const loadOf = ex => { const m = {}; ex.forEach(x => { const e = EXO[x.id], n = x.sets.length * (e.k === 'plyo' ? 0.5 : 1); if (e.k === 'flex') return; e.p.forEach(k => { m[k] = (m[k] || 0) + n; }); e.s.forEach(k => { m[k] = (m[k] || 0) + n * 0.4; }); }); return m; };
/* Corpulence du double, de 0 à 4 sans palier : celle choisie, puis suivie avec le poids. Taux de masse grasse au milieu de chaque choix ;
   un kilo pris ou perdu depuis le choix compte pour trois quarts de graisse, le reste pour les muscles et l'eau. */
const FAT_PCT = { m: [8, 12.5, 18.5, 26, 34], f: [15, 21, 27.5, 34.5, 42] };
function bodyFat() {
  const p = S.prof, f = p.fat ?? 1, r = p.fatRef; if (!r || !p.kg || Math.abs(p.kg - r.kg) < 0.3) return f;
  const T = FAT_PCT[p.sex] || FAT_PCT.m.map((v, i) => (v + FAT_PCT.f[i]) / 2);
  const pct = T[r.f], bf = Math.max(3, (r.kg * pct / 100 + (p.kg - r.kg) * 0.75) / p.kg * 100);
  if (bf <= T[0]) return 0; if (bf >= T[4]) return 4;
  let i = 0; while (bf > T[i + 1]) i++; return i + (bf - T[i]) / (T[i + 1] - T[i]);
}
/* nouvelle pesée : une par jour (la dernière compte) ; le premier poids connu sert de repère à la corpulence choisie */
function weighed(kg, before) {
  const p = S.prof, d = iso(); if (p.kgs.length && p.kgs[p.kgs.length - 1][0] === d) p.kgs.pop(); p.kgs.push([d, kg]); if (p.kgs.length > 400) p.kgs.shift();
  if (!p.fatRef && p.fat !== null) p.fatRef = { kg: before || kg, f: p.fat };
}
function heatMap() {
  const h = {}, now = +clock();
  for (let i = S.sessions.length - 1; i >= 0; i--) {
    const s = S.sessions[i], hours = Math.max(0, (now - s.at) / 36e5); if (hours > 120) break;
    [loadOf(s.ex), Cardio.fatigue(s)].forEach(l => Object.entries(l).forEach(([m, n]) => { h[m] = (h[m] || 0) + Math.min(1, n / 7) * Math.exp(-hours / 30); }));
  }
  Object.keys(h).forEach(m => { h[m] = h[m] < 0.07 ? 0 : Math.min(1, h[m]); });
  return h;
}

/* ---------- Niveau général ---------- */
const xpFor = l => Math.round(200 * Math.pow(l - 1, 1.75) / 10) * 10;
const levelOf = xp => { let l = 1; while (xpFor(l + 1) <= xp) l++; return l; };
const RANKS = [['Signal faible', 'Faint signal'], ['Circuit fermé', 'Closed circuit'], ['Haute tension', 'High voltage'], ['Surcharge', 'Overload'], ['Réacteur', 'Reactor'], ['Plasma', 'Plasma'], ['Supernova', 'Supernova']];
const rankOf = l => RANKS[Math.min(RANKS.length - 1, Math.floor((l - 1) / 5))];
const combo = n => Math.min(2, 1 + n * 0.05);

/* ---------- Série : on tient tant qu'aucun rendez-vous n'est manqué ----------
   Un jour prévu compte comme tenu si une séance a eu lieu depuis le jour prévu précédent :
   s'entraîner la veille au lieu du jour même ne casse rien. Un repos conseillé et accepté compte aussi. */
const isSlot = d => S.prof.days.includes(weekday(d));
function prevSlot(d) { for (let i = 1; i <= 7; i++) { const x = addDays(d, -i); if (isSlot(x)) return x; } return addDays(d, -7); }
const trained = (from, to) => S.sessions.some(s => !s.cardio && s.date > from && s.date <= to) || Object.keys(S.rests).some(d => d > from && d <= to);
/* une séance cardio tient le rendez-vous du jour même, mais ne remplace pas la musculation du lendemain */
const held = d => trained(prevSlot(d), d) || Cardio.onDay(d);
function checkStreak() {
  const st = S.streak, yesterday = addDays(iso(), -1);
  if (!st.eval || !S.prof.days.length || S.paused) { st.eval = yesterday; return; }
  let used = 0, lost = 0;
  for (let d = addDays(st.eval, 1); d <= yesterday; d = addDays(d, 1)) {
    if (!isSlot(d) || held(d) || !st.n) continue;
    if (st.shields > 0) { st.shields--; used++; } else { lost = st.n; st.n = 0; st.fuel = 0; }
  }
  if (st.eval < yesterday) st.eval = yesterday;
  if (lost) S.notice = { k: 'lost', n: lost }; else if (used) S.notice = { k: 'shield', n: used };
  save();
}
/* prochain rendez-vous à honorer */
function nextSlot() {
  if (!S.prof.days.length) return null;
  const today = iso();
  for (let i = 0; i < 15; i++) { const d = addDays(today, i); if (isSlot(d) && !trained(prevSlot(d), today) && !Cardio.onDay(d)) return d; }
  return null;
}
const dueToday = () => !S.paused && nextSlot() === iso();

/* ---------- Quêtes de la semaine (« contracts » dans la sauvegarde) ---------- */
/* f : avancée de la semaine ; goal : but, calé sur les jours et la durée choisis pour ne jamais pousser au surmenage */
const lifted = s => s.ex.some(x => !isFlex(x.id)), worked = () => S.sessions.filter(lifted);      /* séances d'effort, sans celles d'étirements seuls */
const musclesOf = l => new Set(l.flatMap(s => s.ex.filter(e => !isFlex(e.id)).flatMap(e => EXO[e.id].p)));
const setsOn = (w, ok) => w.reduce((n, s) => n + s.ex.reduce((a, e) => a + (!isFlex(e.id) && EXO[e.id].p.some(ok) ? e.sets.length : 0), 0), 0);
const near = (v, step, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v / step) * step)), weekHours = () => slotsLeft() * S.prof.min / 60 * (eased() ? 0.6 : 1);
/* première semaine : les quêtes ne comptent que les jours prévus qui restaient au départ */
function slotsLeft() { const wk = monday(iso()), n = S.prof.days.length; if (S.sessions.some(s => s.date < wk)) return Math.max(1, n); const from = S.sessions.reduce((a, s) => s.date < a ? s.date : a, iso()); let k = 0; for (let d = from; d <= addDays(wk, 6); d = addDays(d, 1)) if (isSlot(d)) k++; return Math.max(1, k); }
const CONTRACTS = {
  rythme:  { n: () => ['Toutes tes séances prévues', 'All your planned sessions'], xp: 150, goal: slotsLeft, f: (w, wk) => new Set([...w.filter(s => !s.cardio || isSlot(s.date)).map(s => s.date), ...Object.keys(S.rests).filter(d => d >= wk && d <= addDays(wk, 6))]).size },
  volume:  { n: g => [`${g} séries dans la semaine`, `${g} sets this week`], xp: 100, goal: () => near(weekHours() * 18, 5, 10, 60), f: w => setsOn(w, () => true) },
  carte:   { n: g => [`${g} muscles différents`, `${g} different muscles`], xp: 120, goal: () => near(weekHours() * 5, 1, 5, 10), f: w => musclesOf(w).size },
  records: { n: g => g > 1 ? [`${g} records battus`, `Break ${g} records`] : ['1 record battu', 'Break 1 record'], xp: 120, goal: () => eased() ? 1 : 2, f: w => w.reduce((n, s) => n + (s.prs || []).length, 0) },
  jambes:  { n: g => [`${g} séries pour les jambes`, `${g} leg sets`], xp: 100, goal: () => near(weekHours() * 5, 1, 4, 14), f: w => setsOn(w, m => MUSCLE[m].side === 'legs') },
  dos:     { n: g => [`${g} séries pour le dos`, `${g} back sets`], xp: 100, goal: () => near(weekHours() * 4, 1, 3, 12), f: w => setsOn(w, m => ['lats', 'traps', 'lowerback'].includes(m)) },
  centre:  { n: g => [`${g} séries d’abdos ou d’obliques`, `${g} abs or obliques sets`], xp: 80, goal: () => near(weekHours() * 3.5, 1, 3, 10), f: w => setsOn(w, m => MUSCLE[m].side === 'core') },
  temps:   { n: g => [`${g} minutes d’effort`, `${g} minutes of work`], xp: 100, goal: () => near(weekHours() * 40, 10, 20, 240), f: w => Math.floor(w.reduce((n, s) => n + s.dur, 0) / 60) },
  /* c : proposée seulement avec un plan cardio */
  cardio:  { c: 1, n: g => g > 1 ? [`${g} séances cardio`, `${g} cardio sessions`] : ['1 séance cardio', '1 cardio session'], xp: 120, goal: () => Math.max(1, Cardio.week().slots.length), f: w => w.filter(s => s.cardio).length }
};
const SHORT = { rythme: ['Séances', 'Sessions'], volume: ['Séries', 'Sets'], carte: ['Muscles', 'Muscles'], records: ['Records', 'Records'], jambes: ['Séries jambes', 'Leg sets'], dos: ['Séries dos', 'Back sets'], centre: ['Séries abdos', 'Core sets'], temps: ['Minutes', 'Minutes'], cardio: ['Cardio', 'Cardio'] };
const daysLeft = () => 7 - (weekday(iso()) + 6) % 7;
function weekContracts() {
  const wk = monday(iso()), keys = Object.keys(CONTRACTS).filter(k => k !== 'rythme' && !CONTRACTS[k].c), r = rng(+day(wk) / 864e5 | 0), pick = S.cardio.on ? ['rythme', 'cardio'] : ['rythme'];
  while (pick.length < 3) pick.push(keys.splice(Math.floor(r() * keys.length), 1)[0]);
  const w = S.sessions.filter(s => s.date >= wk && s.date <= addDays(wk, 6));
  return pick.map(k => {                                              /* s : nom court pour l'accueil */ const c = CONTRACTS[k], goal = c.goal(), v = c.f(w, wk); return { k, id: wk + k, n: c.n(goal), s: SHORT[k], xp: c.xp, v: Math.min(v, goal), goal, done: v >= goal || !!S.contracts[wk + k] }; });
}

/* ---------- Badges ---------- */
const tonnage = () => S.sessions.reduce((n, s) => n + s.ex.reduce((a, e) => a + e.sets.reduce((b, k) => b + k.w * (EXO[e.id].u === 's' ? 0 : k.r), 0), 0), 0);
const BADGES = {
  first:   [['Étincelle', 'Spark'], ['Première séance', 'First session'], () => S.sessions.length >= 1],
  ten:     [['Rodage', 'Broken in'], ['10 séances', '10 sessions'], () => S.sessions.length >= 10],
  fifty:   [['Régime de croisière', 'Cruising speed'], ['50 séances', '50 sessions'], () => S.sessions.length >= 50],
  hundred: [['Cœur blindé', 'Armoured core'], ['100 séances', '100 sessions'], () => S.sessions.length >= 100],
  s5:      [['Sous tension', 'Live wire'], ['5 séances d’affilée', '5 in a row'], () => S.streak.best >= 5],
  s15:     [['Sans coupure', 'No downtime'], ['15 séances d’affilée', '15 in a row'], () => S.streak.best >= 15],
  s40:     [['Courant continu', 'Direct current'], ['40 séances d’affilée', '40 in a row'], () => S.streak.best >= 40],
  map:     [['Tout allumé', 'All lit up'], ['Les 15 muscles travaillés', 'All 15 muscles trained'], () => musclesOf(S.sessions).size >= ALL.length],
  test:    [['Étalonné', 'Calibrated'], ['Test de départ fait', 'Starting test done'], () => S.tests.length >= 1],
  fly:     [['Décollage', 'Lift-off'], ['Premier exercice explosif', 'First explosive exercise'], () => S.sessions.some(s => s.ex.some(e => isPlyo(e.id)))],
  supple:  [['Souplesse', 'Supple'], ['10 séances avec étirements', '10 sessions with stretching'], () => S.sessions.filter(s => s.ex.some(e => isFlex(e.id))).length >= 10],
  pr10:    [['Dépassement', 'Overdrive'], ['10 records battus', '10 records broken'], () => S.sessions.reduce((n, s) => n + (s.prs || []).length, 0) >= 10],
  breath:  [['Second souffle', 'Second wind'], ['Première séance cardio', 'First cardio session'], () => Cardio.all().length >= 1],
  k5:      [['Cinq bornes', 'Five clicks'], ['5 km courus d’une traite', '5 km in one run'], () => Cardio.runs().some(s => s.cardio.m >= 4975)],
  k10:     [['Grand tour', 'Grand tour'], ['10 km courus d’une traite', '10 km in one run'], () => Cardio.runs().some(s => s.cardio.m >= 9950)],
  km100:   [['Cent bornes', 'Century'], ['100 km parcourus à pied', '100 km on foot'], () => Cardio.all().reduce((n, s) => n + (['run', 'walk'].includes(s.cardio.k) ? s.cardio.m : 0), 0) >= 1e5],
  spikes:  [['Pics de tension', 'Voltage spikes'], ['10 séances de fractionné', '10 interval sessions'], () => Cardio.all().filter(s => s.cardio.ty === 'int').length >= 10],
  duo:     [['Double circuit', 'Dual circuit'], ['2 séances de muscu et 2 de cardio dans la semaine', '2 lifting and 2 cardio sessions in a week'], () => { const by = {}; S.sessions.forEach(s => { const w = by[monday(s.date)] = by[monday(s.date)] || [0, 0]; if (s.cardio) w[1]++; else if (lifted(s)) w[0]++; }); return Object.values(by).some(w => w[0] > 1 && w[1] > 1); }],
  t10:     [['Dix tonnes', 'Ten tonnes'], ['10 000 kg soulevés au total', '10,000 kg lifted in total'], () => tonnage() >= 1e4],
  t100:    [['Cent tonnes', 'Hundred tonnes'], ['100 000 kg soulevés au total', '100,000 kg lifted in total'], () => tonnage() >= 1e5],
  dawn:    [['Avant le jour', 'Before dawn'], ['Une séance commencée avant 7 h', 'A session started before 7 am'], () => S.sessions.some(s => new Date(s.at - s.dur * 1000).getHours() < 7 && new Date(s.at - s.dur * 1000).getHours() >= 3)]
};

/* ---------- Séance en cours ---------- */
function startSession(n, items, planIdx = null) {
  S.active = { n, planIdx, start: +clock(), cur: 0, timer: null, items: items.map(i => Object.assign({}, i, { log: [] })) }; save();
}
const doneSets = a => a.items.reduce((n, i) => n + i.log.length, 0);
const plannedSets = a => a.items.reduce((n, i) => n + (i.aux ? 0 : Math.max(i.sets, i.log.length)), 0);
/* jour d'entraînement de plus : à appeler avant d'ajouter la séance */
function countDay(out, d) {
  const st = S.streak; if (S.sessions.some(s => s.date === d)) return;
  st.n++; st.fuel++; out.streakUp = true; if (st.n > st.best) st.best = st.n;
  if (st.fuel >= 5) { st.fuel = 0; if (st.shields < 3) { st.shields++; out.shield = true; } }
}
const questsDone = () => new Set(weekContracts().filter(c => S.contracts[c.id]).map(c => c.id));
/* bonus de série, quêtes, XP et badges, communs à la musculation et au cardio ; rec est déjà dans S.sessions */
function comboLine(out, xp) { const mult = combo(S.streak.n); if (mult <= 1) return xp; const bonus = Math.round(xp * (mult - 1)); out.lines.push([t('Bonus de série ×', 'Streak bonus ×') + mult.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 2 }), bonus]); return xp + bonus; }
function reward(out, rec, before, xp = comboLine(out, out.lines.reduce((n, l) => n + l[1], 0))) {
  weekContracts().forEach(c => { if (c.done && !before.has(c.id)) { S.contracts[c.id] = 1; out.contracts.push(c); out.lines.push([t('Quête : ', 'Quest: ') + tr(c.n), c.xp]); xp += c.xp; } });
  rec.xp = xp; S.xp += xp; out.xp = xp; out.to = S.xp;
  Object.entries(BADGES).forEach(([k, b]) => { if (!S.badges[k] && b[2]()) { S.badges[k] = rec.date; out.badges.push(k); } });
}
/* clôt la séance et renvoie le bilan à afficher */
function finishSession() {
  const a = S.active, today = iso(), ex = a.items.filter(i => i.log.length).map(i => ({ id: i.ex, sets: i.log }));
  const out = { sets: doneSets(a), lines: [], prs: [], contracts: [], badges: [], from: S.xp, streakUp: false, shield: false };
  ex.forEach(x => { const prev = a.test ? null : bestOf(x.id); if (!prev) return; let b = null; x.sets.forEach(k => { const p = power(EXO[x.id], k); if (p > prev.p + 1e-6 && (!b || p > b.p)) b = { p, set: k }; }); if (b) out.prs.push({ id: x.id, set: b.set }); });
  countDay(out, today);
  /* une série bâclée rapporte moins, et au-delà de 10 séries par muscle dans la séance, la moitié */
  const seen = {}; let worth = 0; a.items.forEach(i => i.log.forEach(k => { const m = EXO[i.ex].p[0], q = isFlex(i.ex) ? 0.4 : i.easy || isPlyo(i.ex) ? 1 : quality(k); seen[m] = (seen[m] || 0) + 1; worth += seen[m] > 10 ? q / 2 : q; }));
  const before = questsDone(), full = out.sets >= plannedSets(a) * 0.8;
  out.lines.push([pl(out.sets, t('série', 'set'), t('séries', 'sets')) + (worth < out.sets * 0.985 && !a.items.some(i => isFlex(i.ex)) ? t(`, utiles à ${Math.round(worth / out.sets * 100)} %`, `, ${Math.round(worth / out.sets * 100)}% useful`) : ''), Math.round(worth * 10)]);
  if (a.test) out.lines.push([t('Test de départ', 'Starting test'), 100]); else if (full) out.lines.push([t('Séance complète', 'Full session'), 50]);
  if (out.prs.length) out.lines.push([pl(out.prs.length, t('record battu', 'record broken'), t('records battus', 'records broken')), out.prs.length * 25]);
  let xp = comboLine(out, out.lines.reduce((n, l) => n + l[1], 0));
  const rec = { date: today, at: +clock(), dur: Math.round((+clock() - a.start) / 1000), n: a.n, ex, prs: out.prs.map(p => p.id), xp: 0 }; if (a.test) rec.test = 1;
  rec.dur = Math.min(rec.dur, 4 * 3600); S.sessions.push(rec); out.dur = rec.dur; delete S.rests[today];
  out.goals = settleGoals(); out.goals.forEach(g => { out.lines.push([t('Objectif : ', 'Goal: ') + tr(EXO[g.id].n), 150]); xp += 150; });
  out.next = a.test ? [] : a.items.filter(i => i.log.length && !EXO[i.ex].k).map(i => ({ id: i.ex, s: suggest({ ex: i.ex, lo: i.lo, hi: i.hi }) })).filter(x => x.s.k !== 'new').sort((p, q) => (q.s.k === 'up') - (p.s.k === 'up')).slice(0, 4);
  reward(out, rec, before, xp);
  if (a.planIdx !== null && S.plan) S.plan.idx = (a.planIdx + 1) % S.plan.days.length;
  S.active = null; out.evo = autoEvolve(); save(); return out;
}

/* ---------- Rappels ---------- */
function icsText() {
  const z = n => String(n).padStart(2, '0'), stamp = d => `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}T${z(d.getHours())}${z(d.getMinutes())}00`;
  const [h, m] = S.prof.hour.split(':').map(Number), url = new URL('./', location.href).href, alarm = (trig, txt) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${trig}`, `DESCRIPTION:${txt}`, 'END:VALARM'];
  const event = (id, days, min, title, note) => {
    let d = iso(); while (!days.includes(weekday(d))) d = addDays(d, 1); const a = day(d); a.setHours(h, m, 0, 0); const b = new Date(+a + min * 6e4), by = days.map(x => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][x]).join(',');
    return ['BEGIN:VEVENT', `UID:surchauffe-${id}@local`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${stamp(a)}`, `DTEND:${stamp(b)}`, `RRULE:FREQ=WEEKLY;BYDAY=${by}`, `SUMMARY:${title}`, `DESCRIPTION:${note}`, `URL:${url}`, ...alarm('-PT30M', t('Séance dans 30 minutes', 'Session in 30 minutes')), ...alarm('PT0M', note), 'END:VEVENT'];
  };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Surchauffe//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...event('rappels', S.prof.days, S.prof.min, t('Séance de musculation', 'Strength session'), t('Ta série tombe à minuit si tu passes ton tour.', 'Your streak ends at midnight if you skip it.')),
    ...(S.cardio.on ? event('cardio', S.cardio.days, 40, t('Séance cardio', 'Cardio session'), t('Le détail de la séance est dans l’appli.', 'The session details are in the app.')) : []), 'END:VCALENDAR', ''].join('\r\n');
}
function googleLink() {
  const ics = icsText(), g = k => (new RegExp(`^${k}:(.*)$`, 'm').exec(ics) || [])[1].trim();
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: g('SUMMARY'), details: g('DESCRIPTION'), dates: `${g('DTSTART')}/${g('DTEND')}`, recur: 'RRULE:' + g('RRULE') });
}
