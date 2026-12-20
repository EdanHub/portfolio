/* Écrans de l'application. Chaque bouton porte data-act="action", traitée dans ACT. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view'), app = $('#app'), over = $('#over'), sheet = $('#sheet');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const ui = { screen: 'body', sel: new Set(), last: null, step: 0, draft: null, dial: null, end: null, stat: 'me', range: 13, exo: null, metric: null, preview: null, tags: [] };
let body = null;
const names = ms => ms.map(m => tr(MUSCLE[m].n)).join(', ');
const mins = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.ceil(s)) % 60).padStart(2, '0')}`;
const btn = (act, label, cls = 'alt', extra = '') => `<button type="button" class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const opt = (act, v, label, on, sub = '') => `<button type="button" class="opt" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
const bar = v => `<span class="bar"><i style="--v:${Math.max(0, Math.min(1, v || 0)).toFixed(3)}"></i></span>`;
const doses = i => `${i.sets} × ${i.lo}-${i.hi}${EXO[i.ex].u === 's' ? ' s' : ''}`;
const exoList = (items, act) => `<ul class="exos">${items.map((i, k) => `<li><b>${tr(EXO[i.ex].n)}</b><span class="q">${doses(i)}</span><span class="dim">${names(EXO[i.ex].p)}</span>${act ? btn(act, t('Changer', 'Swap'), 'txt small', `data-v="${k}" aria-label="${t('Changer', 'Swap')} ${esc(tr(EXO[i.ex].n))}"`) : ''}</li>`).join('')}</ul>`;

let toastT = 0;
function toast(msg) { const e = $('#toast'); e.textContent = msg; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); }
const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* non pris en charge */ } };

/* ---------- Son : deux notes courtes, sans fichier ---------- */
let audio = null;
function wakeAudio() { if (!S.prof.sound) return; try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { audio = null; } }
function beep(freqs) {
  if (!S.prof.sound || !audio) return;
  freqs.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * 0.16; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.15); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.17); });
}

/* ---------- Écran allumé pendant la séance ---------- */
let lock = null;
async function awake(on) { try { if (on && !lock && navigator.wakeLock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } else if (!on && lock) { await lock.release(); lock = null; } } catch (e) { lock = null; } }

/* ---------- Notifications ----------
   Sans serveur, une page web ne peut prévenir que si elle est encore ouverte (même en arrière-plan).
   Les rappels quand l'appli est fermée passent par le calendrier du téléphone. */
const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
async function notify(title, text, tag) {
  if (!canNotify()) return;
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, { body: text, tag, renotify: true, icon: '../assets/icons/sport-icon-192.png?v=4', badge: '../assets/icons/sport-icon-192.png?v=4' }); } catch (e) { /* refusé par le système */ }
}
function once(key) { const k = 'surchauffe.rappel', v = iso() + key; try { const seen = JSON.parse(localStorage.getItem(k) || '[]').filter(x => x.startsWith(iso())); if (seen.includes(v)) return false; localStorage.setItem(k, JSON.stringify([...seen, v])); } catch (e) { return false; } return true; }
function remind() {
  if (!S.setup || S.active || !dueToday() || !canNotify()) return;
  const n = clock(), now = n.getHours() * 60 + n.getMinutes(), [h, m] = S.prof.hour.split(':').map(Number), due = h * 60 + m;
  if (now >= due && now < due + 60 && once('heure')) notify(t('C’est l’heure', 'It’s time'), S.streak.n ? t(`Ta série de ${S.streak.n} t’attend.`, `Your streak of ${S.streak.n} is waiting.`) : t('Une séance, et la série démarre.', 'One session and the streak starts.'), 'seance');
  else if (now >= Math.max(1230, due + 90) && S.streak.n && once('soir')) notify(t('Dernier appel', 'Last call'), t(`Ta série de ${S.streak.n} tombe à minuit. 20 minutes suffisent.`, `Your streak of ${S.streak.n} ends at midnight. 20 minutes is enough.`), 'seance');
}
function badge() { try { if (S.setup && dueToday()) navigator.setAppBadge?.(1); else navigator.clearAppBadge?.(); } catch (e) { /* non pris en charge */ } }

/* ---------- Corps ---------- */
/* apparence du personnage : rang, avancée du niveau et développement de chaque muscle */
function evolve(now) {
  if (!body) return; const r = ui.preview;
  if (r !== null) body.evolve({ tier: r === 6 ? 6.4 : r + 0.95, xp: 0.72, grow: Object.fromEntries(ALL.map(m => [m, 0.1 + r * 0.14])) });
  else body.evolve({ tier: tierOf(XP.value), xp: within(XP.value), grow: growth() }, now);
}
/* étiquettes des points faibles, reliées au muscle pendant que le corps tourne */
function placeTags() {
  if (!body || ui.screen !== 'body' || !ui.tags.length) return;
  const W = over.clientWidth, H = over.clientHeight, svg = $('.leads', over); if (!svg) return; let low = -99;
  ui.tags.forEach((m, i) => {
    const e = over.querySelector(`[data-tag="${m}"]`), ln = svg.children[i], q = body.locate(m, 1); if (!e || !q) return;
    const x = Math.min(W - e.offsetWidth - 20, W / 2 + H * 0.3), y = Math.max(low + e.offsetHeight + 6, Math.min(H - 46 - (ui.tags.length - i) * (e.offsetHeight + 6), q.y - 22)); low = y;
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.classList.toggle('back', !q.seen);
    ln.setAttribute('d', `M${(x - 5).toFixed(1)} ${(y + 13).toFixed(1)}H${Math.max(q.x + 4, x - 20).toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`); ln.style.opacity = q.seen ? 1 : 0;
  });
}
function paintBody() {
  if (!body) return;
  evolve();
  const sc = ui.screen, wide = innerWidth >= 900;
  body.active(wide || ['body', 'run', 'end', 'hello'].includes(sc));
  if (sc === 'run' && S.active) {
    const done = {}, plan = {}; S.active.items.forEach(i => { const e = EXO[i.ex], add = (o, n) => { e.p.forEach(m => { o[m] = (o[m] || 0) + n; }); e.s.forEach(m => { o[m] = (o[m] || 0) + n * 0.4; }); }; add(done, i.log.length); add(plan, Math.max(i.sets, i.log.length)); });
    const h = {}; Object.keys(plan).forEach(m => { const x = done[m] / plan[m]; h[m] = x ? 0.2 + 0.8 * x * Math.min(1, plan[m] / 3) : 0; }); EXO[S.active.items[S.active.cur].ex].p.forEach(m => { h[m] = Math.max(h[m], 0.12); });
    body.heat(h); body.select(new Set());
  } else if (sc === 'end') { body.heat(Object.fromEntries(Object.entries(ui.end.load).map(([m, n]) => [m, Math.min(1, 0.35 + n / 9)]))); body.select(new Set()); }
  /* la fatigue reste dans les violets et magentas : l'orange vif est réservé aux muscles choisis */
  else { body.heat(Object.fromEntries(Object.entries(heatMap()).map(([m, n]) => [m, n * 0.5]))); body.select(sc === 'body' ? ui.sel : new Set()); }
}
function aim() { if (!body) return; if (ui.screen === 'run' && S.active) body.look(EXO[S.active.items[S.active.cur].ex].p[0]); else body.whole(); }

/* ---------- Affichage ---------- */
const SCREENS = {};
function go(screen) { ui.screen = screen; render(); view.scrollTop = 0; aim(); }
function render() {
  if (ui.screen !== 'end') XP.set(S.xp);
  app.dataset.screen = ui.screen; app.dataset.step = ui.step; over.innerHTML = '';
  $('#hud').innerHTML = hud(); $('#nav').innerHTML = [['body', t('Corps', 'Body')], ['plan', t('Programme', 'Programme')], ['stats', t('Progression', 'Progress')], ['prefs', t('Réglages', 'Settings')]].map(([k, l]) => `<button type="button" data-act="tab" data-v="${k}" ${ui.screen === k ? 'aria-current="page"' : ''}>${l}</button>`).join('');
  view.innerHTML = SCREENS[ui.screen](); paintBody(); badge();
}
function deadline() {
  if (S.paused) return [t('En pause', 'Paused'), false];
  const d = nextSlot(); if (!d) return [t('Aucun jour prévu', 'No day planned'), false];
  if (d !== iso()) return [t(`Prochaine : ${dayName(d)}`, `Next: ${dayName(d)}`), false];
  const n = clock(), left = 1440 - n.getHours() * 60 - n.getMinutes(); return [t(`Aujourd’hui, encore ${left >= 60 ? Math.floor(left / 60) + ' h' : left + ' min'}`, `Today, ${left >= 60 ? Math.floor(left / 60) + ' h' : left + ' min'} left`), true];
}
function hud() {
  const n = S.streak.n, l = levelOf(S.xp), [txt, hot] = deadline(), sh = S.streak.shields;
  return `<button type="button" class="streak" data-act="streak" aria-label="${t('Détail de la série', 'Streak details')}"><span class="num ${n ? '' : 'dim'}">${n}</span><p><b>${n > 1 ? t('séances d’affilée', 'sessions in a row') : n ? t('séance d’affilée', 'session in a row') : t('Série à lancer', 'Start a streak')}</b><span class="${hot ? 'hot' : 'dim'}">${txt}</span>${sh ? `<br><span class="dim small">${pl(sh, t('bouclier', 'shield'), t('boucliers', 'shields'))}</span>` : ''}</p></button>
    <button type="button" class="level" data-act="tab" data-v="stats"><b>${t('Niveau', 'Level')} ${l}</b><span class="dim">${tr(rankOf(l))}</span></button>${xpBar()}`;
}
const xpBar = (cls = '') => { const l = levelOf(S.xp); return `<canvas class="xp ${cls}" role="img" aria-label="${t(`Niveau ${l}, ${nb(S.xp - xpFor(l))} XP sur ${nb(xpFor(l + 1) - xpFor(l))}`, `Level ${l}, ${nb(S.xp - xpFor(l))} of ${nb(xpFor(l + 1) - xpFor(l))} XP`)}"></canvas>`; };
/* autour du corps : les notes du joueur à gauche, ses points faibles à droite */
function scanner() {
  ui.tags = [];
  if (ui.preview !== null) return `<p class="peek" role="status"><span class="dim">${t('Aperçu, niveau', 'Preview, level')} ${ui.preview * 5 + 1}</span><b>${tr(RANKS[ui.preview])}</b></p>`;
  if (ui.sel.size) return '';
  if (!analysed()) return S.sessions.length ? `<button type="button" class="vit" data-act="stat-tab" data-v="me"><span class="dim">${t('Analyse dans', 'Analysis in')}<br>${pl(NEED - S.sessions.length, t('séance', 'session'), t('séances', 'sessions'))}</span></button>` : '';
  const weak = weakSpots().sort((a, b) => Body.VIEW[b.m][1] - Body.VIEW[a.m][1]); ui.tags = weak.map(w => w.m);
  return `<button type="button" class="vit" data-act="stat-tab" data-v="me" aria-label="${t('Mon profil', 'My profile')} : ${playerStats().map(x => `${x.n} ${x.v}`).join(', ')}">${playerStats().map(x => `<span>${x.n}<b class="num">${x.v}</b><i style="--v:${x.v / 100}"></i></span>`).join('')}</button>
    <svg class="leads" aria-hidden="true">${weak.map(() => '<path/>').join('')}</svg>${weak.map(w => `<button type="button" class="tag" data-act="weak" data-tag="${w.m}" data-v="${w.m}"><b>${tr(MUSCLE[w.m].n)}</b>${w.tag}</button>`).join('')}`;
}

/* Corps : choisir ses muscles, ou lancer la séance prévue */
SCREENS.body = () => {
  const ms = [...ui.sel], h = heatMap(); let c = '';
  if (ui.last) { const m = ui.last, r = Math.round((1 - (h[m] || 0)) * 100), L = muscleLevels()[m]; c = `<div class="callout"><b>${tr(MUSCLE[m].n)}</b><span class="dim">${t('Niveau', 'Level')} ${L.lvl}<br>${r >= 95 ? t('Récupéré', 'Recovered') : t(`Récupéré à ${r} %`, `${r}% recovered`)}</span></div>`; }
  over.innerHTML = c + scanner() + btn('flip', body && body.isBack() ? t('Voir la face', 'See front') : t('Voir le dos', 'See back'), 'txt flip');
  const same = k => ms.length === PRESETS[k][1].length && PRESETS[k][1].every(m => ui.sel.has(m));
  const chips = `<div class="opts">${Object.keys(PRESETS).map(k => opt('preset', k, tr(PRESETS[k][0]), same(k))).join('')}${opt('muscles', '', t('Liste des muscles', 'Muscle list'), false)}</div>`;
  if (ms.length) {
    const tired = ms.filter(m => (h[m] || 0) > 0.5);
    return `<div class="tray">${chips}<div class="picked"><b>${esc(tr(sessionName(ms)))}</b>${tired.length ? `<br><span class="dim small">${t('Encore chaud : ', 'Still warm: ') + names(tired)}</span>` : ''}</div><div class="row">${btn('clear', t('Effacer', 'Clear'))}<div style="flex:3">${btn('make', t('Créer la séance', 'Build the session'), 'go')}</div></div></div>`;
  }
  const d = S.plan && S.plan.days[S.plan.idx];
  return `<div class="tray"><h2>${t('Touche les muscles à faire chauffer', 'Tap the muscles to heat up')}</h2>${chips}${S.active ? btn('resume', t('Reprendre la séance en cours', 'Resume your session'), 'go') : d ? btn('next', `<span>${t('Lancer : ', 'Start: ') + tr(d.n)}<br><small>${d.items.length} ${t('exercices', 'exercises')}, ${estimate(d.items)} min</small></span>`, 'go') : btn('plan-sheet', t('Créer mon programme', 'Build my programme'), 'go')}</div>`;
};

/* Programme */
SCREENS.plan = () => {
  const wk = monday(iso()), today = iso();
  const cells = WEEK.map((w, i) => { const d = addDays(wk, i), done = S.sessions.some(s => s.date === d), slot = isSlot(d) && !S.paused, miss = slot && d < today && !held(d) && S.sessions.length && S.sessions[0].date < d; return `<div class="${done ? 'done' : miss ? 'miss' : slot && d >= today ? 'plan' : ''} ${d === today ? 'now' : ''}" aria-label="${tr(DAYS[w])} ${done ? t('fait', 'done') : miss ? t('manqué', 'missed') : slot ? t('prévu', 'planned') : t('repos', 'rest')}">${tr(DAYS[w]).slice(0, 3)}<i></i></div>`; }).join('');
  let h = `<h1>${t('Programme', 'Programme')}</h1><div class="week">${cells}</div>`;
  if (!S.plan) return h + `<h2>${t('Pas encore de programme', 'No programme yet')}</h2><p class="dim" style="margin:8px 0 18px">${t(`Choisis les muscles et l’appli répartit le travail sur tes ${pl(S.prof.days.length, 'jour', 'jours')} par semaine.`, `Pick the muscles and the app spreads the work over your ${pl(S.prof.days.length, 'day', 'days')} a week.`)}</p>${btn('plan-sheet', t('Créer mon programme', 'Build my programme'), 'go')}`;
  const p = S.plan, d = p.days[p.idx];
  h += `<div class="next"><p class="dim">${t('Prochaine séance', 'Next session')}</p><h2>${tr(d.n)}</h2>${exoList(d.items, 'plan-swap')}${btn('next', t(`Démarrer, ${estimate(d.items)} min`, `Start, ${estimate(d.items)} min`), 'go')}</div>`;
  for (let k = 1; k < p.days.length; k++) { const i = (p.idx + k) % p.days.length, x = p.days[i]; h += `<details><summary>${tr(x.n)}<span class="dim">${x.items.length} ${t('exercices', 'exercises')}</span></summary><div class="inner">${exoList(x.items)}${btn('plan-pick', t('Faire celle-ci d’abord', 'Do this one first'), 'alt', `data-v="${i}"`)}</div></details>`; }
  return h + `<div class="row" style="margin-top:20px">${btn('replan', t('Autres exercices', 'Other exercises'))}${btn('plan-sheet', t('Changer les muscles', 'Change muscles'))}</div>`;
};

/* Progression : profil du joueur, courbes, carnet */
SCREENS.stats = () => `<div class="tabs" role="tablist">${[['me', t('Profil', 'Profile')], ['curves', t('Courbes', 'Charts')], ['log', t('Carnet', 'Logbook')]].map(([k, n]) => `<button type="button" role="tab" aria-selected="${ui.stat === k}" data-act="stat-tab" data-v="${k}">${n}</button>`).join('')}</div>${STATS[ui.stat]()}`;
const STATS = {};
STATS.me = () => {
  const l = levelOf(S.xp), b = xpFor(l + 1), r = rankAt(l), weak = weakSpots(), left = NEED - S.sessions.length;
  return `<h1>${tr(rankOf(l))}</h1><p class="dim" style="margin-top:6px">${t(`Niveau ${l}. Encore ${nb(b - S.xp)} XP avant le suivant.`, `Level ${l}. ${nb(b - S.xp)} XP to the next one.`)}</p>${xpBar('big')}
  <div class="row between"><span class="dim small">${r < 6 ? t(`Évolution au niveau ${r * 5 + 6}`, `Evolves at level ${r * 5 + 6}`) : t('Dernière évolution atteinte', 'Final evolution reached')}</span>${btn('ranks', t('Voir les évolutions', 'See the evolutions'), 'txt small" style="white-space:nowrap')}</div>
  <section><h2>${t('Tes stats', 'Your stats')}</h2>${left > 0 ? `<p class="dim">${t(`L’appli a besoin de ${pl(left, 'séance', 'séances')} de plus pour t’analyser.`, `The app needs ${pl(left, 'more session', 'more sessions')} to analyse you.`)}</p>` : `<ul class="marks">${playerStats().map(x => `<li><span>${x.n}</span>${bar(x.v / 100)}<b class="num">${x.v}</b><small>${x.d}</small></li>`).join('')}</ul>`}</section>
  ${left > 0 ? '' : `<section><h2>${t('Points faibles', 'Weak spots')}</h2>${weak.length ? `<ul class="weak">${weak.map(w => `<li><b>${tr(MUSCLE[w.m].n)}</b><p>${w.why}</p><p class="dim">${w.fix}</p></li>`).join('')}</ul>${btn('boost', t('Créer une séance ciblée', 'Build a targeted session'), 'go')}<p class="dim small" style="margin-top:10px">${t('Les prochaines séances générées leur donnent déjà la priorité.', 'The next generated sessions already give them priority.')}</p>` : `<p class="dim">${t('Aucun muscle en retard sur les 4 dernières semaines. Continue comme ça.', 'No muscle lagging over the last 4 weeks. Keep going.')}</p>`}</section>`}
  <section><h2>${t('Contrats de la semaine', 'This week’s contracts')}</h2>${weekContracts().map(c => `<div class="deal ${c.done ? 'done' : ''}"><div class="row between"><b>${tr(c.n)}</b><span class="dim">${c.done ? t('Rempli', 'Done') : `${c.v}/${c.goal}`}</span></div><span class="dim small">+${c.xp} XP</span>${bar(c.v / c.goal)}</div>`).join('')}</section>`;
};

const RANGES = { 5: ['1 mois', '1 month'], 13: ['3 mois', '3 months'], 26: ['6 mois', '6 months'], 0: ['Tout', 'All'] };
const METRICS = {
  kg:  { n: ['Charge', 'Load'], f: v => `${kg(v)} kg`, ok: e => isLoaded(e) },
  max: { n: ['Max estimé', 'Estimated max'], f: v => `${kg(v)} kg`, ok: e => isLoaded(e) && e.u === 'r' },
  top: { n: ['Meilleure série', 'Best set'], f: (v, e) => `${nb(v)} ${e.u === 's' ? 's' : 'reps'}`, ok: () => true },
  sum: { n: ['Total', 'Total'], f: (v, e) => `${nb(v)} ${e.u === 's' ? 's' : 'reps'}`, ok: () => true }
};
STATS.curves = () => {
  Chart.reset(); if (!S.sessions.length) return `<h1>${t('Courbes', 'Charts')}</h1><p class="dim" style="margin-top:8px">${t('Elles se tracent dès ta deuxième séance.', 'They appear from your second session.')}</p>`;
  const cs = getComputedStyle(view), w = Math.floor(view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), from = ui.range ? addDays(iso(), -7 * ui.range) : '0', cut = a => a.filter(p => p.d >= from);
  const span = { 5: t('en 1 mois', 'in 1 month'), 13: t('en 3 mois', 'in 3 months'), 26: t('en 6 mois', 'in 6 months'), 0: t('depuis le début', 'since the start') }[ui.range];
  /* la courbe repart de 0 % au début de la période affichée */
  const index = (title, kind, what, empty) => {
    const all = indexSeries(kind), p = cut(all), before = all.filter(x => x.d < from).pop(), l = before ? [Object.assign({}, before, { d: from }), ...p] : p;
    if (l.length < 2) return `<section><h2>${title}</h2><p class="dim">${all.length ? t('Pas encore assez de séances sur cette période.', 'Not enough sessions in this period yet.') : empty}</p></section>`;
    const q = l.map(x => ({ d: x.d, v: (x.v / l[0].v - 1) * 100 })), f = v => pct(v / 100);
    return `<section><h2>${title}</h2><p class="lead"><b class="num">${f(q[q.length - 1].v)}</b><span class="dim">${what}<br>${span}</span></p>${Chart.make(q, { w, fmt: f, label: title })}</section>`;
  };
  const reps = cut(weeklyReps()), full = reps.filter(x => !x.now), avg = full.length ? full.reduce((a, x) => a + x.v, 0) / full.length : 0, vol = reps.length && reps.some(x => x.v);
  const ids = [...new Set(inOrder().reverse().flatMap(s => s.ex.map(x => x.id)))]; if (!ids.includes(ui.exo)) ui.exo = ids.find(i => exoSeries(i).length > 1) || ids[0];
  const e = EXO[ui.exo], ms = Object.keys(METRICS).filter(k => METRICS[k].ok(e)); if (!ms.includes(ui.metric)) ui.metric = ms[0];
  const M = METRICS[ui.metric], h = cut(exoSeries(ui.exo)), fm = v => M.f(v, e), up = h.length > 1 ? h[h.length - 1][ui.metric] - h[0][ui.metric] : 0;
  return `<div class="opts even" role="group" aria-label="${t('Période', 'Period')}">${[5, 13, 26, 0].map(r => opt('range', r, tr(RANGES[r]), ui.range === r)).join('')}</div>
  ${index(t('Charge', 'Load'), 'load', t('de force', 'stronger'), t('Se mesure sur les exercices avec haltères, barre ou machine.', 'Measured on exercises with dumbbells, barbell or machines.'))}
  <section><h2>${t('Répétitions', 'Reps')}</h2>${vol ? `<p class="lead"><b class="num">${nb(full.length ? avg : reps[reps.length - 1].v)}</b><span class="dim">${full.length ? t('reps par semaine', 'reps a week') + '<br>' + t('en moyenne', 'on average') : t('reps cette semaine', 'reps this week')}</span></p>${Chart.make(reps, { w, fmt: v => `${nb(v)} reps`, tick: nb, label: t('Répétitions par semaine', 'Reps per week'), bars: true, note: reps[reps.length - 1].now && reps.length > 1 ? t('La semaine en cours est en plus clair.', 'The current week is lighter.') : '' })}` : `<p class="dim">${t('Aucune répétition sur cette période.', 'No reps in this period.')}</p>`}</section>
  ${index(t('Endurance', 'Endurance'), 'hold', t('de reps et de temps tenu', 'reps and hold time'), t('Se mesure sur les exercices au poids du corps et au temps.', 'Measured on bodyweight and timed exercises.'))}
  <section><h2>${t('Par exercice', 'By exercise')}</h2><select data-set="exo" aria-label="${t('Exercice', 'Exercise')}">${ids.map(i => `<option value="${i}" ${i === ui.exo ? 'selected' : ''}>${tr(EXO[i].n)}</option>`).join('')}</select>
    <div class="opts" style="margin:10px 0 16px">${ms.map(k => opt('metric', k, tr(METRICS[k].n), ui.metric === k)).join('')}</div>
    ${h.length ? `<p class="lead"><b class="num">${fm(h[h.length - 1][ui.metric])}</b><span class="dim">${h.length > 1 ? (up ? `${up > 0 ? '+' : '−'}${fm(Math.abs(up))}` : t('stable', 'steady')) + '<br>' + span : t('première mesure', 'first measure')}</span></p>${h.length > 1 ? Chart.make(h.map(x => ({ d: x.d, v: x[ui.metric] })), { w, fmt: fm, tick: kg, label: tr(e.n) + ', ' + tr(M.n) }) : ''}
    <details><summary>${t('Voir les chiffres', 'See the numbers')}</summary><div class="inner"><table><thead><tr><th scope="col">${t('Date', 'Date')}</th><th scope="col">${t('Séries', 'Sets')}</th></tr></thead><tbody>${h.slice().reverse().map(x => `<tr><td>${Chart.short(x.d)}</td><td>${x.sets.map(k => setText(ui.exo, k)).join(', ')}</td></tr>`).join('')}</tbody></table></div></details>` : `<p class="dim">${t('Pas fait sur cette période.', 'Not done in this period.')}</p>`}</section>`;
};

STATS.log = () => {
  const today = iso(), start = addDays(monday(today), -77), by = {}, heat = heatMap(), lv = muscleLevels();
  S.sessions.forEach(s => { by[s.date] = (by[s.date] || 0) + s.ex.reduce((n, e) => n + e.sets.length, 0); });
  const ramp = ['#3F2A93', '#A3248F', '#E84A4A', '#FF8A3A'], cells = Array.from({ length: 84 }, (_, i) => { const d = addDays(start, i), n = by[d]; return `<i class="${d > today ? 'future' : ''} ${d === today ? 'today' : ''}" ${n ? `style="background:${ramp[Math.min(3, Math.floor(Math.max(0, n - 3) / 5))]}" title="${d} : ${n}"` : ''}></i>`; }).join('');
  const recs = [...new Set(S.sessions.slice().reverse().flatMap(s => s.ex.map(e => e.id)))].map(id => ({ id, b: bestOf(id) })).filter(r => r.b);
  const recList = l => `<ul class="exos">${l.map(r => `<li><b>${tr(EXO[r.id].n)}</b><span class="q">${setText(r.id, r.b.set)}</span></li>`).join('')}</ul>`;
  const kgs = tonnage();
  return `<div class="facts" style="margin-top:0"><div><b class="num">${nb(S.sessions.length)}</b><span>${t('séances', 'sessions')}</span></div><div><b class="num">${nb(S.streak.best)}</b><span>${t('meilleure série', 'best streak')}</span></div><div><b class="num">${kgs >= 1e4 ? (kgs / 1000).toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 1 }) : nb(kgs)}</b><span>${kgs >= 1e4 ? t('tonnes soulevées', 'tonnes lifted') : t('kg soulevés', 'kg lifted')}</span></div></div>
  <section><h2>${t('12 dernières semaines', 'Last 12 weeks')}</h2><div class="grid" role="img" aria-label="${t('Séances par jour sur 12 semaines', 'Sessions per day over 12 weeks')}">${cells}</div></section>
  <section><h2>${t('Niveau des muscles', 'Muscle levels')}</h2><ul class="mus">${ALL.slice().sort((x, y) => lv[y].sets - lv[x].sets).map(m => `<li><span>${tr(MUSCLE[m].n)}</span>${bar(lv[m].pct)}<span class="dim small">${lv[m].lvl}${(heat[m] || 0) > 0.3 ? t(', chaud', ', warm') : ''}</span></li>`).join('')}</ul></section>
  ${recs.length ? `<section><h2>${t('Records', 'Records')}</h2>${recList(recs.slice(0, 5))}${recs.length > 5 ? `<details><summary>${t('Tous les records', 'All records')}<span class="dim">${recs.length}</span></summary><div class="inner">${recList(recs.slice(5))}</div></details>` : ''}</section>` : ''}
  <section><h2>${t('Badges', 'Badges')}</h2><ul class="badges">${Object.entries(BADGES).map(([k, x]) => `<li class="${S.badges[k] ? 'on' : 'off'}"><b>${tr(x[0])}</b>${tr(x[1])}</li>`).join('')}</ul></section>
  ${S.sessions.length ? `<section><h2>${t('Historique', 'History')}</h2>${S.sessions.map((s, i) => ({ s, i })).reverse().slice(0, 40).map(({ s, i }) => `<details><summary>${esc(Array.isArray(s.n) ? tr(s.n) : t('Séance', 'Session'))}<span class="dim">${day(s.date).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' })}, ${mins(s.dur)}</span></summary><div class="inner"><ul class="exos">${s.ex.map(e => `<li><b>${tr(EXO[e.id].n)}</b><span></span><span class="dim">${e.sets.map(k => setText(e.id, k)).join(', ')}</span></li>`).join('')}</ul>${btn('del-session', t('Supprimer cette séance', 'Delete this session'), 'txt danger small', `data-v="${i}"`)}</div></details>`).join('')}</section>` : ''}`;
};

/* Réglages et premier lancement partagent les mêmes champs */
const F = {
  eq: () => `<div class="opts">${opt('eq', '', t('Aucun, poids du corps', 'None, bodyweight'), !S.prof.eq.length)}${Object.keys(EQUIP).map(k => opt('eq', k, tr(EQUIP[k]), S.prof.eq.includes(k))).join('')}</div>`,
  lvl: () => `<div class="opts even">${LEVELS.map((l, i) => opt('lvl', i + 1, tr(l), S.prof.lvl === i + 1)).join('')}</div>`,
  goal: () => `<div class="opts wide">${Object.entries(GOALS).map(([k, g]) => opt('goal', k, tr(g.n), S.prof.goal === k, tr(g.d))).join('')}</div>`,
  days: () => `<div class="opts even">${WEEK.map(d => `<button type="button" class="opt" data-act="day" data-v="${d}" aria-pressed="${S.prof.days.includes(d)}" aria-label="${tr(DAYS[d])}">${tr(DAYS[d]).slice(0, 2)}</button>`).join('')}</div>`,
  hour: () => `<input type="time" data-set="hour" value="${esc(S.prof.hour)}" aria-label="${t('Heure d’entraînement', 'Training time')}">`,
  min: () => `<div class="opts even">${[20, 30, 45, 60, 75].map(m => opt('min', m, m, S.prof.min === m)).join('')}</div>`,
  notif: () => {
    const ok = canNotify(), refused = 'Notification' in window && Notification.permission === 'denied';
    const site = !('Notification' in window) ? (isIOS && !standalone ? t('Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil : Partager, puis Sur l’écran d’accueil. Ouvre-la depuis son icône et reviens ici.', 'On iPhone, first add the app to your home screen: Share, then Add to Home Screen. Open it from its icon and come back here.') : t('Ce navigateur ne prend pas en charge les notifications.', 'This browser does not support notifications.')) : refused ? t('Les notifications sont bloquées. Autorise-les dans les réglages du téléphone ou du navigateur.', 'Notifications are blocked. Allow them in your phone or browser settings.') : ok ? t('Actives : fin de repos et rappel du jour, tant que l’appli reste ouverte en arrière-plan.', 'On: end of rest and daily reminder, as long as the app stays open in the background.') : t('Fin de repos et rappel du jour, tant que l’appli reste ouverte en arrière-plan.', 'End of rest and daily reminder, as long as the app stays open in the background.');
    return `<p class="dim">${t('Le calendrier du téléphone te prévient même quand l’appli est fermée : 30 minutes avant, puis à l’heure dite.', 'Your phone calendar alerts you even when the app is closed: 30 minutes before, then on time.')}</p><div class="stack"><div class="row">${btn('ics', t('Calendrier', 'Calendar'))}${btn('gcal', 'Google Agenda')}</div><p class="dim">${site}</p>${'Notification' in window && !ok && !refused ? btn('notif', t('Activer les notifications', 'Turn on notifications')) : ''}</div>`;
  }
};
const field = (title, html, hint = '') => `<div class="field"><h3>${title}</h3>${hint ? `<p class="dim">${hint}</p>` : ''}${html}</div>`;
SCREENS.prefs = () => `<h1>${t('Réglages', 'Settings')}</h1>
  ${field(t('Jours d’entraînement', 'Training days'), F.days(), t('Chaque jour coché est un rendez-vous pour ta série. Venir la veille compte aussi.', 'Each ticked day is an appointment for your streak. Coming the day before counts too.'))}
  ${field(t('Heure', 'Time'), F.hour())}${field(t('Rappels', 'Reminders'), F.notif())}
  ${field(t('Matériel', 'Equipment'), F.eq())}${field(t('Durée d’une séance, en minutes', 'Session length, in minutes'), F.min())}${field(t('Niveau', 'Level'), F.lvl())}${field(t('Objectif', 'Goal'), F.goal())}
  ${field(t('Pause', 'Pause'), btn('pause', S.paused ? t('Reprendre la série', 'Resume the streak') : t('Mettre la série en pause', 'Pause the streak')), t('Maladie, blessure, vacances : la série se fige et ne casse pas.', 'Illness, injury, holidays: the streak freezes and does not break.'))}
  ${field(t('Son et langue', 'Sound and language'), `<div class="opts">${opt('sound', '', S.prof.sound ? t('Son activé', 'Sound on') : t('Son coupé', 'Sound off'), S.prof.sound)}${opt('lang', 'fr', 'Français', LANG === 'fr')}${opt('lang', 'en', 'English', LANG === 'en')}</div>`)}
  ${field(t('Données', 'Data'), `<div class="row">${btn('export', t('Sauvegarder', 'Back up'))}${btn('import', t('Restaurer', 'Restore'))}</div>${btn('wipe', t('Tout effacer', 'Erase everything'), 'txt danger')}`, t('Tout reste sur cet appareil. Sauvegarde le fichier de temps en temps : vider le navigateur efface l’historique.', 'Everything stays on this device. Save the file now and then: clearing the browser erases your history.'))}
  <p class="dim small" style="margin-top:28px">${t('En cas de douleur ou de problème de santé, demande l’avis d’un médecin avant de t’entraîner.', 'If you have pain or a health condition, ask a doctor before training.')}</p>`;

SCREENS.hello = () => {
  const k = ui.step, next = label => `<div style="margin-top:26px">${btn('hello-next', label, 'go')}</div>${k > 1 ? btn('hello-back', t('Retour', 'Back'), 'txt') : ''}`;
  if (k === 0) return `<h1 style="font-size:46px">Surchauffe</h1><p style="margin:12px 0 0;font-size:18px">${t('Voici ton corps, à froid. Touche un muscle, l’appli construit la séance, et il chauffe à chaque série.', 'This is your body, cold. Tap a muscle, the app builds the session, and it heats up with every set.')}</p>${next(t('Commencer', 'Get started'))}${btn('import', t('J’ai déjà une sauvegarde', 'I already have a backup'), 'txt')}`;
  if (k === 1) return `<h1>${t('Qu’as-tu sous la main ?', 'What do you have at hand?')}</h1><div class="field">${F.eq()}</div>${next(t('Continuer', 'Continue'))}`;
  if (k === 2) return `<h1>${t('D’où pars-tu ?', 'Where are you starting from?')}</h1>${field(t('Niveau', 'Level'), F.lvl())}${field(t('Objectif', 'Goal'), F.goal())}${next(t('Continuer', 'Continue'))}`;
  if (k === 3) return `<h1>${t('Quand t’entraînes-tu ?', 'When do you train?')}</h1>${field(t('Jours', 'Days'), F.days(), t('Ta série tient tant que tu n’en manques aucun.', 'Your streak holds as long as you miss none.'))}${field(t('Heure', 'Time'), F.hour())}${field(t('Durée, en minutes', 'Length, in minutes'), F.min())}${next(t('Continuer', 'Continue'))}`;
  return `<h1>${t('On te prévient ?', 'Want a nudge?')}</h1><div class="field">${F.notif()}</div>${next(t('Choisir mes muscles', 'Pick my muscles'))}`;
};

/* ---------- Séance ---------- */
const curItem = () => S.active.items[S.active.cur];
function dial() {
  const a = S.active, i = curItem(), key = a.cur + ':' + i.ex + ':' + i.log.length;
  if (!ui.dial || ui.dial.key !== key) { const p = i.log[i.log.length - 1]; ui.dial = Object.assign({ key }, p ? { w: p.w, r: p.r } : suggest(i)); }
  return ui.dial;
}
const stepOf = e => e.eq.some(q => q === 'bar' || q === 'cable' || q === 'machine') ? 2.5 : 1;
SCREENS.run = () => {
  const a = S.active, i = curItem(), e = EXO[i.ex], n = i.log.length, full = n >= i.sets, last = a.cur === a.items.length - 1, prev = lastSets(i.ex), d = dial();
  const segs = `<div class="segs" aria-hidden="true">${a.items.map((x, k) => `<span class="${k === a.cur ? 'cur' : ''}">${Array.from({ length: Math.max(x.sets, x.log.length) }, (_, j) => `<i class="${j < x.log.length ? 'on' : ''}"></i>`).join('')}</span>`).join('')}</div>`;
  const pr = bestOf(i.ex), head = `<div class="run"><div class="row between">${btn('quit', t('Quitter', 'Leave'), 'txt')}<span class="dim">${t('Exercice', 'Exercise')} ${a.cur + 1}/${a.items.length}</span></div>${segs}`;
  const log = n ? `<div class="logged">${i.log.map((s, k) => `<button type="button" class="${pr && power(e, s) > pr.p ? 'pr' : ''}" data-act="undo" data-v="${k}" aria-label="${t('Retirer la série', 'Remove set')} ${k + 1}">${setText(i.ex, s)}</button>`).join('')}</div>` : '';
  if (a.timer) {
    const rest = a.timer.k === 'rest', nx = full ? a.items[a.cur + 1] : i;
    return head + `<div class="clock"><h2>${rest ? t('Repos', 'Rest') : tr(e.n)}</h2><span class="num" id="clock" role="timer"></span>${'<span class="bar"><i id="clockbar"></i></span>'}<p class="dim">${rest && nx ? (full ? t('Ensuite : ', 'Next: ') + tr(EXO[nx.ex].n) : t(`Ensuite : série ${n + 1} sur ${i.sets}`, `Next: set ${n + 1} of ${i.sets}`)) : tr(e.cue)}</p></div><div class="row">${btn('more', '+15 s')}${btn('skip', rest ? t('Passer', 'Skip') : t('Terminer la série', 'End set'))}</div>${log}</div>`;
  }
  const num = (k, label, step) => `<div class="dial"><button type="button" data-act="dial" data-v="${k}:-${step}" aria-label="${t('Moins', 'Less')}">−</button><label>${label}<input type="number" inputmode="decimal" min="0" step="any" data-dial="${k}" value="${d[k]}"></label><button type="button" data-act="dial" data-v="${k}:${step}" aria-label="${t('Plus', 'More')}">+</button></div>`;
  const hint = prev ? t('La dernière fois : ', 'Last time: ') + prev.map(s => setText(i.ex, s)).join(', ') : isLoaded(e) ? t('Première fois : prends une charge avec laquelle tu pourrais faire 2 reps de plus.', 'First time: pick a load that would leave you 2 reps in reserve.') : t(`Objectif : ${i.lo} à ${i.hi} ${e.u === 's' ? 'secondes' : 'reps'}.`, `Target: ${i.lo} to ${i.hi} ${e.u === 's' ? 'seconds' : 'reps'}.`);
  const main = full ? (last ? btn('finish', t('Terminer la séance', 'Finish the session'), 'go') : btn('fwd', t('Exercice suivant', 'Next exercise'), 'go'))
    : e.u === 's' ? btn('work', t(`Lancer la série ${n + 1} sur ${i.sets}`, `Start set ${n + 1} of ${i.sets}`), 'go') : btn('log', t(`Série ${n + 1} sur ${i.sets} faite`, `Set ${n + 1} of ${i.sets} done`), 'go');
  return head + `<h1>${tr(e.n)}</h1><p class="dim">${tr(e.cue)}</p>${log}${full ? '<div style="height:18px"></div>' : `<div class="dials">${isLoaded(e) ? num('w', 'kg', stepOf(e)) : ''}${num('r', e.u === 's' ? t('secondes', 'seconds') : 'reps', e.u === 's' ? 5 : 1)}</div>`}${main}<p class="dim small" style="margin-top:12px">${hint}</p>
    <div class="row between" style="margin-top:4px">${full ? btn('extra', t('Une série de plus', 'One more set'), 'txt') : n ? btn('skip-ex', t('Passer à la suite', 'Move on'), 'txt') : btn('swap', t('Changer d’exercice', 'Swap exercise'), 'txt')}${a.cur ? btn('prev', t('Précédent', 'Previous'), 'txt') : !last && !full && !n ? btn('skip-ex', t('Suivant', 'Next'), 'txt') : ''}</div></div>`;
};
function setTimer(k, secs) { S.active.timer = { k, end: +clock() + secs * 1000, total: secs }; save(); render(); tick(); }
function tick() {
  const tm = S.active && S.active.timer; if (!tm || ui.screen !== 'run') return;
  const left = (tm.end - clock()) / 1000; if (left <= 0) return timeUp(left > -5);
  const c = $('#clock'); if (!c) return; const txt = mmss(left); if (c.textContent !== txt) { c.textContent = txt; if (left <= 3.2) beep([440]); }
  $('#clockbar').style.setProperty('--v', (tm.k === 'rest' ? left / tm.total : 1 - left / tm.total).toFixed(4));
}
function timeUp(loud) {
  const k = S.active.timer.k; S.active.timer = null;
  if (loud) { beep([660, 880]); buzz([120, 60, 120]); if (document.hidden) notify(k === 'rest' ? t('Repos terminé', 'Rest is over') : t('Série terminée', 'Set complete'), tr(EXO[curItem().ex].n), 'repos'); }
  if (k === 'work') return logSet(); afterRest();
}
function afterRest() { const i = curItem(); if (i.log.length >= i.sets && S.active.cur < S.active.items.length - 1) { S.active.cur++; save(); render(); aim(); } else { save(); render(); } }
function logSet() {
  const a = S.active, i = curItem(), d = dial(), e = EXO[i.ex], s = { w: isLoaded(e) ? Math.max(0, +d.w || 0) : 0, r: Math.max(1, Math.round(+d.r || 0)) }, pr = bestOf(i.ex);
  const before = Math.max(0, ...i.log.map(x => power(e, x))); i.log.push(s); buzz(30);
  if (pr && power(e, s) > Math.max(pr.p, before) + 1e-6) { toast(t(`Record : ${setText(i.ex, s)}`, `Record: ${setText(i.ex, s)}`)); beep([523, 659, 784]); }
  if (body) body.scan();
  if (i.log.length >= i.sets && a.cur === a.items.length - 1) { save(); render(); } else setTimer('rest', i.rest);
}
SCREENS.end = () => {
  const o = ui.end, l = levelOf(XP.value);
  return `<div class="end"><p class="dim">${t(`Séance terminée, ${mins(o.dur)}`, `Session complete, ${mins(o.dur)}`)}</p><h1>${o.streakUp && S.streak.n > 1 ? t(`${S.streak.n} séances d’affilée`, `${S.streak.n} sessions in a row`) : t('Bien chauffé', 'Nicely heated')}</h1>
    <p style="margin-top:14px"><span class="num xp" id="xp">+${nb(o.xp)}</span> XP</p><div class="row between lv"><b id="lv" aria-live="polite">${t('Niveau', 'Level')} ${l}</b><span class="dim" id="rk">${tr(rankOf(l))}</span></div>${xpBar('big')}
    <ul class="sum">${o.lines.map(x => `<li><span>${esc(x[0])}</span><span>+${nb(x[1])}</span></li>`).join('')}</ul>
    ${o.prs.map(p => `<p class="win"><b>${t('Record', 'Record')}</b><br>${tr(EXO[p.id].n)}, ${setText(p.id, p.set)}</p>`).join('')}${o.shield ? `<p class="win"><b>${t('Bouclier gagné', 'Shield earned')}</b><br>${t('Il protège ta série une fois si tu manques un jour.', 'It protects your streak once if you miss a day.')}</p>` : ''}${o.badges.map(b => `<p class="win"><b>${tr(BADGES[b][0])}</b><br>${tr(BADGES[b][1])}</p>`).join('')}
    <p class="dim" style="margin:20px 0">${deadline()[0]}.</p>${btn('tab', t('Retour au corps', 'Back to the body'), 'go', 'data-v="body"')}</div>`;
};
/* la barre se remplit, et le personnage change sous les yeux quand un niveau est franchi */
function countUp() {
  const o = ui.end, here = () => ui.screen === 'end' && ui.end === o;
  XP.play(o.from, o.to, {
    step(k) { if (!here()) return; $('#xp').textContent = '+' + nb(o.xp * k); evolve(); },
    level(l, was) {
      if (!here()) return; const e = $('#lv'); e.textContent = `${t('Niveau', 'Level')} ${l}`; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); $('#rk').textContent = tr(rankOf(l));
      if (body) body.burst(); beep([523, 784, 1046, 1318]); buzz([40, 30, 120]);
      const up = rankAt(l) > rankAt(was); over.innerHTML = `<p class="rise ${up ? 'rank' : ''} t${rankAt(l)}"><span>${up ? t('Nouvelle évolution', 'New evolution') : t('Niveau', 'Level')}</span><b>${up ? tr(rankOf(l)) : l}</b></p>`;
    }
  });
}

/* ---------- Panneaux ---------- */
function openSheet(title, html, foot = '') {
  sheet.innerHTML = `<header><h2 id="sheet-title">${title}</h2>${btn('close', t('Fermer', 'Close'), 'txt')}</header><div>${html}</div>${foot ? `<footer>${foot}</footer>` : ''}`; if (!sheet.open) { sheet.showModal(); sheet.focus(); } sheet.scrollTop = 0;
}
const closeSheet = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
function buildSheet() {
  const d = ui.draft, miss = d.missing.length ? `<p class="dim" style="margin-top:10px">${t('Pas assez de temps pour : ', 'Not enough time for: ') + names(d.missing)}.</p>` : '';
  openSheet(esc(tr(d.n)), `<p class="dim small" style="margin-bottom:8px">${t('Durée, en minutes', 'Length, in minutes')}</p><div class="opts even">${[20, 30, 45, 60, 75].map(m => opt('draft-min', m, m, d.min === m)).join('')}</div>
    <p class="dim small" style="margin:14px 0 4px">${t('Matériel : ', 'Equipment: ')}${S.prof.eq.length ? S.prof.eq.map(k => tr(EQUIP[k])).join(', ') : t('poids du corps', 'bodyweight')}</p>${exoList(d.items, 'draft-swap')}${miss}${btn('draft-again', t('Proposer autre chose', 'Suggest something else'), 'txt')}`,
    btn('draft-go', t(`Démarrer, ${estimate(d.items)} min`, `Start, ${estimate(d.items)} min`), 'go'));
}
function makeDraft(seed) { const ms = ui.draft.ms; Object.assign(ui.draft, generate(ms, { min: ui.draft.min, seed: seed || Date.now() })); buildSheet(); }
function swapSheet(act, item, taken) { const l = swaps(item.ex, taken); openSheet(t('Remplacer par', 'Replace with'), l.length ? `<ul class="exos">${l.map(e => `<li><b>${tr(e.n)}</b>${btn(act, t('Choisir', 'Choose'), 'txt', `data-v="${e.id}"`)}<span class="dim">${names(e.p)}</span></li>`).join('')}</ul>` : `<p class="dim">${t('Aucun autre exercice avec ton matériel. Ajoutes-en dans Réglages.', 'No other exercise with your equipment. Add some in Settings.')}</p>`); }
const musclePick = (act, set) => `<div class="opts">${ALL.map(m => opt(act, m, tr(MUSCLE[m].n), set.has(m))).join('')}</div>`;
function planSheet() { openSheet(t('Mon programme', 'My programme'), `<p class="dim" style="margin-bottom:14px">${t(`${pl(S.prof.days.length, 'séance', 'séances')} par semaine, ${S.prof.min} min chacune. Décoche ce que tu ne veux pas travailler.`, `${pl(S.prof.days.length, 'session', 'sessions')} a week, ${S.prof.min} min each. Untick what you do not want to train.`)}</p>${musclePick('plan-m', ui.planSel)}`, btn('plan-go', t('Construire le programme', 'Build the programme'), 'go', ui.planSel.size ? '' : 'disabled')); }
const ask = (title, text, act, label, v = '') => openSheet(title, `<p>${text}</p>`, `<div class="row">${btn('close', t('Annuler', 'Cancel'))}${btn(act, label, 'alt', `data-v="${esc(v)}"`)}</div>`);

function saveFile(name, text, type) {
  const blob = new Blob([text], { type }), file = new File([blob], name, { type });
  if (coarse && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/* un réglage modifié pendant qu'un programme existe : on le signale, sans rien changer d'office */
const refit = () => { if (S.plan && ui.screen === 'prefs') toast(t('Pris en compte au prochain programme généré', 'Applies to the next programme you generate')); };
const keepScroll = fn => { const y = view.scrollTop; fn(); view.scrollTop = y; };

/* ---------- Actions ---------- */
let peekT = 0;
const unpeek = () => { clearTimeout(peekT); if (ui.preview === null) return; ui.preview = null; XP.preview(null); };
const draftFor = ms => { ui.draft = { ms, n: sessionName(ms), min: S.prof.min }; makeDraft(); };
const ACT = {
  'stat-tab'(v) { ui.stat = v; go('stats'); },
  range(v) { ui.range = +v; keepScroll(render); }, metric(v) { ui.metric = v; keepScroll(render); },
  ranks() { const now = rankAt(levelOf(S.xp)); openSheet(t('Évolutions', 'Evolutions'), `<p class="dim" style="margin-bottom:8px">${t('Ton personnage et ta barre changent tous les 5 niveaux, un peu plus à chaque niveau.', 'Your character and bar change every 5 levels, a little more with each one.')}</p><ul class="exos">${RANKS.map((r, i) => `<li><b>${tr(r)}</b>${btn('peek', t('Aperçu', 'Preview'), 'txt', `data-v="${i}" aria-label="${t('Aperçu', 'Preview')} ${tr(r)}"`)}<span class="dim">${i === now ? t('Ton rang actuel. ', 'Your current rank. ') : `${t('Niveau', 'Level')} ${i * 5 + 1}. `}${tr(RANK_FX[i])}</span></li>`).join('')}</ul>`); },
  peek(v) { closeSheet(); ui.sel.clear(); ui.last = null; ui.preview = +v; XP.preview(+v); go('body'); if (body) body.burst(); clearTimeout(peekT); peekT = setTimeout(() => { unpeek(); if (ui.screen === 'body') render(); }, 8000); },
  weak(v) { const w = weakSpots().find(x => x.m === v); if (!w) return; if (body) body.look(v); openSheet(tr(MUSCLE[v].n), `<p>${w.why}</p><p class="dim" style="margin-top:8px">${w.fix}</p>`, `<div class="stack">${btn('weak-go', t('Créer une séance pour ce muscle', 'Build a session for this muscle'), 'go', `data-v="${v}"`)}${btn('boost', t('Cibler tous mes points faibles', 'Target all my weak spots'), 'alt wide')}</div>`); },
  'weak-go': v => draftFor([v]), boost: () => draftFor(weakSpots().map(w => w.m)),
  close: closeSheet,
  tab: v => { closeSheet(); unpeek(); if (v === 'body' && ui.end) { XP.stop(S.xp); ui.end = null; } go(v); },
  flip() { if (body) body.whole(body.isBack() ? 0.3 : Math.PI - 0.3); $('.flip').textContent = body && body.isBack() ? t('Voir la face', 'See front') : t('Voir le dos', 'See back'); },
  preset(v) { const ms = PRESETS[v][1], same = ms.length === ui.sel.size && ms.every(m => ui.sel.has(m)); ui.sel = new Set(same ? [] : ms); ui.last = null; const x = $('.tray .opts').scrollLeft; render(); $('.tray .opts').scrollLeft = x; },
  muscles() { openSheet(t('Muscles', 'Muscles'), musclePick('pick-m', ui.sel), btn('close', t('Valider', 'Done'), 'go')); },
  'pick-m'(v, e) { ui.sel.has(v) ? ui.sel.delete(v) : ui.sel.add(v); e.setAttribute('aria-pressed', ui.sel.has(v)); render(); },
  clear() { ui.sel.clear(); ui.last = null; render(); },
  make() { const ms = [...ui.sel]; ui.draft = { ms, n: sessionName(ms), min: S.prof.min }; makeDraft(); },
  'draft-min'(v) { ui.draft.min = +v; makeDraft(); }, 'draft-again': () => makeDraft(),
  'draft-swap'(v) { ui.swapAt = +v; swapSheet('draft-set', ui.draft.items[+v], ui.draft.items.map(i => i.ex)); },
  'draft-set'(v) { const i = ui.draft.items; i[ui.swapAt] = prescribe(EXO[v], i[ui.swapAt].sets); buildSheet(); },
  'draft-go'() { begin(ui.draft.n, ui.draft.items); },
  next() { const p = S.plan; begin(p.days[p.idx].n, p.days[p.idx].items, p.idx); },
  resume() { go('run'); awake(true); wakeAudio(); },
  'plan-sheet'() { ui.planSel = new Set(S.plan ? S.plan.muscles : ui.sel.size ? ui.sel : ALL); planSheet(); },
  'plan-m'(v, e) { ui.planSel.has(v) ? ui.planSel.delete(v) : ui.planSel.add(v); e.setAttribute('aria-pressed', ui.planSel.has(v)); $('[data-act="plan-go"]').disabled = !ui.planSel.size; },
  'plan-go'() { buildPlan([...ui.planSel]); closeSheet(); go('plan'); },
  replan() { const i = S.plan.idx; buildPlan(S.plan.muscles); S.plan.idx = Math.min(i, S.plan.days.length - 1); save(); render(); toast(t('Nouveaux exercices', 'New exercises')); },
  'plan-pick'(v) { S.plan.idx = +v; save(); go('plan'); },
  'plan-swap'(v) { ui.swapAt = +v; const it = S.plan.days[S.plan.idx].items; swapSheet('plan-set', it[+v], it.map(i => i.ex)); },
  'plan-set'(v) { const it = S.plan.days[S.plan.idx].items; it[ui.swapAt] = prescribe(EXO[v], it[ui.swapAt].sets); save(); closeSheet(); render(); },

  eq(v) { const e = S.prof.eq; S.prof.eq = !v ? [] : e.includes(v) ? e.filter(x => x !== v) : [...e, v]; save(); keepScroll(render); refit(); },
  lvl(v) { S.prof.lvl = +v; save(); keepScroll(render); refit(); }, goal(v) { S.prof.goal = v; save(); keepScroll(render); refit(); }, min(v) { S.prof.min = +v; save(); keepScroll(render); refit(); },
  day(v) { const d = S.prof.days, n = +v; if (d.includes(n) && d.length === 1) return toast(t('Garde au moins un jour', 'Keep at least one day')); checkStreak(); S.prof.days = d.includes(n) ? d.filter(x => x !== n) : [...d, n]; save(); keepScroll(render); refit(); },
  sound() { S.prof.sound = !S.prof.sound; save(); keepScroll(render); wakeAudio(); beep([660, 880]); },
  lang(v) { if (v === LANG) return; localStorage.setItem('lang', v); const u = new URL(location.href); u.searchParams.delete('lang'); u.hash = ''; history.replaceState(null, '', u.href); location.reload(); },
  pause() { checkStreak(); S.paused = !S.paused; S.streak.eval = addDays(iso(), -1); save(); keepScroll(render); toast(S.paused ? t('Série figée', 'Streak frozen') : t('C’est reparti', 'Back on')); },
  async notif() { const r = await Notification.requestPermission(); keepScroll(render); if (r === 'granted') notify(t('Notifications actives', 'Notifications on'), t('On se retrouve au prochain rendez-vous.', 'See you at the next appointment.'), 'test'); },
  ics: () => saveFile(t('rappels-seances.ics', 'session-reminders.ics'), icsText(), 'text/calendar'),
  gcal: () => window.open(googleLink(), '_blank', 'noopener'),
  export: () => saveFile(`surchauffe-${iso()}.json`, JSON.stringify(Object.assign({ app: 'surchauffe' }, S)), 'application/json'),
  import: () => $('#file').click(),
  wipe: () => ask(t('Tout effacer ?', 'Erase everything?'), t(`Tes ${S.sessions.length} séances, ta série et ton niveau seront perdus. C’est définitif.`, `Your ${S.sessions.length} sessions, streak and level will be lost. This cannot be undone.`), 'wipe-go', t('Effacer', 'Erase')),
  'wipe-go'() { S = blank(); save(); closeSheet(); ui.sel.clear(); ui.step = 0; go('hello'); },
  'del-session': v => ask(t('Supprimer la séance ?', 'Delete the session?'), t('Les records et niveaux des muscles seront recalculés. L’XP et la série ne changent pas.', 'Records and muscle levels are recalculated. XP and streak do not change.'), 'del-go', t('Supprimer', 'Delete'), v),
  'del-go'(v) { S.sessions.splice(+v, 1); save(); closeSheet(); keepScroll(render); },
  streak() { const s = S.streak; openSheet(s.n ? t(`Série de ${s.n}`, `Streak of ${s.n}`) : t('Ta série', 'Your streak'), `<div class="stack"><p>${t('Elle monte d’un cran à chaque jour d’entraînement et tombe si tu manques un jour prévu. Venir la veille compte.', 'It goes up with each training day and ends if you miss a planned day. Coming the day before counts.')}</p><p>${t(`Plus elle est longue, plus tu gagnes d’XP : ×${kgx(combo(s.n))} en ce moment, jusqu’à ×2.`, `The longer it is, the more XP you earn: ×${kgx(combo(s.n))} right now, up to ×2.`)}</p><p>${t(`Toutes les 5 séances, tu gagnes un bouclier (3 au maximum) qui absorbe un jour manqué. Tu en as ${s.shields}, le prochain arrive dans ${pl(5 - s.fuel, 'séance', 'séances')}.`, `Every 5 sessions you earn a shield (3 at most) that absorbs a missed day. You have ${s.shields}, the next one comes in ${pl(5 - s.fuel, 'session', 'sessions')}.`)}</p><p class="dim">${t(`Ton record : ${s.best}.`, `Your best: ${s.best}.`)}</p></div>`); },

  'hello-next'() { if (ui.step < 4) { ui.step++; render(); view.scrollTop = 0; if (body) body.scan(); return; } S.setup = true; S.streak.eval = addDays(iso(), -1); save(); go('body'); if (body) body.scan(); },
  'hello-back'() { ui.step--; render(); },

  dial(v) { const [k, n] = v.split(':'), d = dial(); d[k] = Math.max(0, Math.round((+d[k] + +n) * 100) / 100); const i = $(`[data-dial="${k}"]`); if (i) i.value = d[k]; },
  log() { wakeAudio(); logSet(); },
  work() { wakeAudio(); setTimer('work', Math.max(5, +dial().r || 30)); },
  more() { const x = S.active.timer; if (!x) return; x.end += 15e3; x.total += 15; if (x.k === 'work') dial().r = x.total; save(); tick(); },
  skip() { const x = S.active.timer; if (!x) return; S.active.timer = null; if (x.k === 'work') { dial().r = Math.max(1, Math.round(x.total - (x.end - clock()) / 1000)); logSet(); } else afterRest(); },
  undo(v) { const i = curItem(), s = i.log[+v]; if (!s) return; i.log.splice(+v, 1); S.active.timer = null; save(); ui.dial = null; render(); toast(t('Série retirée', 'Set removed')); },
  extra() { curItem().sets = curItem().log.length + 1; save(); render(); },
  fwd() { S.active.cur++; S.active.timer = null; save(); render(); view.scrollTop = 0; aim(); }, 'skip-ex'() { const a = S.active; if (a.cur < a.items.length - 1) ACT.fwd(); else ACT.quit(); }, prev() { S.active.cur--; save(); render(); aim(); },
  swap() { swapSheet('swap-set', curItem(), S.active.items.map(i => i.ex)); },
  'swap-set'(v) { const a = S.active; a.items[a.cur] = Object.assign(prescribe(EXO[v], curItem().sets), { log: [] }); save(); closeSheet(); render(); aim(); },
  quit() { const n = doneSets(S.active); openSheet(t('Quitter la séance', 'Leave the session'), `<p class="dim">${n ? t(`${pl(n, 'série enregistrée', 'séries enregistrées')}.`, `${pl(n, 'set logged', 'sets logged')}.`) : t('Aucune série enregistrée.', 'No set logged.')}</p>`, `<div class="stack">${n ? btn('finish', t('Terminer maintenant', 'Finish now'), 'go') : ''}<div class="row">${btn('tab', t('Reprendre plus tard', 'Resume later'), 'alt', 'data-v="body"')}${btn('drop', t('Abandonner', 'Discard'))}</div></div>`); },
  drop() { S.active = null; save(); closeSheet(); awake(false); go('body'); },
  finish() { closeSheet(); if (!doneSets(S.active)) return; const load = loadOf(S.active.items.filter(i => i.log.length).map(i => ({ id: i.ex, sets: i.log }))); ui.end = finishSession(); ui.end.load = load; XP.stop(ui.end.from); awake(false); ui.sel.clear(); ui.last = null; go('end'); countUp(); if (body) body.scan(); beep([523, 659]); buzz([60, 40, 60, 40, 200]); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
};
const kgx = n => n.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 2 });
function begin(n, items, idx = null) { closeSheet(); unpeek(); wakeAudio(); startSession(n, items, idx); ui.dial = null; go('run'); awake(true); if (body) body.scan(); }

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.v, b); });
document.addEventListener('input', e => { const d = e.target.dataset; if (d.dial) dial()[d.dial] = Math.max(0, parseFloat(e.target.value) || 0); });
sheet.addEventListener('close', () => { if (ui.screen === 'body' && body) body.whole(); });
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (ui.screen === 'stats' && ui.stat === 'curves') keepScroll(render); } });
document.addEventListener('change', e => { if (e.target.dataset.set === 'exo') { ui.exo = e.target.value; keepScroll(render); $('[data-set="exo"]').focus(); } });
document.addEventListener('change', e => { if (e.target.dataset.set === 'hour' && /^\d\d:\d\d$/.test(e.target.value)) { S.prof.hour = e.target.value; save(); } });
document.addEventListener('focusin', e => { if (e.target.dataset.dial) e.target.select(); });
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (d.app !== 'surchauffe') throw 0; delete d.app; S = adopt(d); S.setup = true; save(); checkStreak(); go('stats'); toast(t(`${S.sessions.length} séances restaurées`, `${S.sessions.length} sessions restored`)); } catch (x) { toast(t('Ce fichier n’est pas une sauvegarde de l’appli', 'This file is not a backup from this app')); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { badge(); return; } if (S.active && ui.screen === 'run') { awake(true); tick(); } else wake(); });
/* au retour dans l'appli : la date a pu changer */
let seen = iso();
function wake() { checkStreak(); if (S.notice) { const n = S.notice; S.notice = null; save(); news(n); } if (seen !== iso()) { seen = iso(); if (ui.screen !== 'run') render(); } else if (ui.screen === 'body') $('#hud').innerHTML = hud(); }
function news(n) {
  if (n.k === 'shield') openSheet(t('Ta série tient', 'Your streak holds'), `<p>${t(`Tu as manqué un rendez-vous, un bouclier a pris le coup. Série : ${S.streak.n}. Il t’en reste ${S.streak.shields}.`, `You missed an appointment and a shield took the hit. Streak: ${S.streak.n}. You have ${S.streak.shields} left.`)}</p>`, btn('close', t('Compris', 'Got it'), 'go'));
  else openSheet(t(`Série arrêtée à ${n.n}`, `Streak ended at ${n.n}`), `<p>${t(`Un jour prévu est passé sans séance. Ton record reste ${S.streak.best}, et ton niveau ne bouge pas. Une séance aujourd’hui relance la série.`, `A planned day went by without a session. Your best is still ${S.streak.best} and your level does not change. One session today restarts the streak.`)}</p>`, btn('close', t('On repart', 'Start again'), 'go'));
}
setInterval(tick, 200); setInterval(() => { remind(); if (ui.screen === 'body' && !document.hidden) wake(); }, 30000);

/* ---------- Démarrage ---------- */
load(); checkStreak(); XP.set(S.xp);
$('#body').setAttribute('aria-label', t('Corps humain en 3D. La liste des muscles est aussi disponible en bouton.', '3D human body. The muscle list is also available as a button.'));
ui.screen = !S.setup ? 'hello' : S.active ? 'run' : 'body'; render();
requestAnimationFrame(() => setTimeout(() => {
  try { body = Body.create($('#body'), { still, onFrame: placeTags, onPick(m) { if (ui.screen !== 'body') return; unpeek(); ui.sel.has(m) ? ui.sel.delete(m) : ui.sel.add(m); ui.last = m; buzz(12); const x = $('.tray .opts').scrollLeft; render(); $('.tray .opts').scrollLeft = x; } }); } catch (e) { console.error(e); }
  if (!body) { $('#stage').innerHTML = `<p class="dim" style="padding:20px">${t('La 3D n’est pas disponible ici. Utilise la liste des muscles.', '3D is not available here. Use the muscle list.')}</p><div id="over" hidden></div>`; return; }
  window.body3d = body; render(); evolve(true); aim(); body.scan(); if (S.notice) wake();
}, 30));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
