/* Écrans de l'application. Chaque bouton porte data-act="action", traitée dans ACT. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view'), app = $('#app'), over = $('#over'), sheet = $('#sheet');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const ui = { screen: 'body', sel: new Set(), last: null, step: 0, draft: null, dial: null, end: null, stat: 'me', range: 13, exo: null, metric: null, preview: null, tags: [], brief: null, demo: null, plan: 'road', week: null };
let body = null;
const names = ms => ms.map(m => tr(MUSCLE[m].n)).join(', ');
const mins = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const mmss = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const btn = (act, label, cls = 'alt', extra = '') => `<button type="button" class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const opt = (act, v, label, on, sub = '') => `<button type="button" class="opt" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
const bar = v => `<span class="bar"><i style="--v:${Math.max(0, Math.min(1, v || 0)).toFixed(3)}"></i></span>`;
/* séries × reps du jour, et kilos dessous : toujours le même objectif partout dans l'appli */
const dose = i => { const s = suggest(i), e = EXO[i.ex]; return `<span class="q">${i.sets} × ${s.r}${e.u === 's' ? ' s' : ''}<small>${isLoaded(e) ? s.w ? `${kg(s.w)} kg` : t('à trouver', 'to find') : e.side ? t(`${s.r / 2} s par côté`, `${s.r / 2} s a side`) : ''}</small></span>`; };
/* nom d'exercice qui ouvre la démonstration ; from : d'où l'on vient, pour y revenir */
const exoName = (id, sub, from = '') => `<button type="button" class="nm" data-act="demo" data-v="${id}" data-from="${from}"><b>${tr(EXO[id].n)}</b><span class="dim">${sub}</span></button>`;

const exoList = (items, act, from) => `<ul class="exos">${items.map((i, k) => `<li>${exoName(i.ex, blocked(i) ? t('Impossible avec ton matériel, sera retiré', 'Not possible with your equipment, will be left out') : names(EXO[i.ex].p), from)}${dose(i)}${act ? btn(act, t('Changer', 'Swap'), 'txt small', `data-v="${k}" aria-label="${t('Changer', 'Swap')} ${esc(tr(EXO[i.ex].n))}"`) : ''}</li>`).join('')}</ul>`;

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
  if (!S.setup || S.active || S.cardio.live || !canNotify()) return;
  const n = clock(), now = n.getHours() * 60 + n.getMinutes(), [h, m] = S.prof.hour.split(':').map(Number), due = h * 60 + m, run = Cardio.todaySlot();
  if (!dueToday()) { if (run && now >= due && now < due + 60 && once('cardio')) notify(t('Cardio aujourd’hui', 'Cardio today'), `${tr(run.n)}, ${run.min} min`, 'seance'); return; }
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
  const ph = $('.phase'), k = body && body.phase(); if (ph && k !== null && ph.dataset.k !== String(k)) { const m = Moves.MOVES[ph.dataset.id], w = m && (m.w[k] || m.w[0]); if (w) { ph.dataset.k = k; ph.textContent = tr(w); } }
  if (!body || ui.demo || ui.screen !== 'body' || !ui.tags.length) return;
  const W = over.clientWidth, H = over.clientHeight, svg = $('.leads', over); if (!svg) return; let low = -99;
  ui.tags.forEach((m, i) => {
    const e = over.querySelector(`[data-tag="${m}"]`), ln = svg.children[i], q = body.locate(m, 1); if (!e || !q) return;
    /* petit écran : seules les étiquettes qui tiennent au-dessus de « Voir le dos » restent */
    const eh = e.offsetHeight + 6, fit = Math.max(1, Math.min(ui.tags.length, Math.floor((H - 46) / eh))), off = i >= fit; e.style.visibility = ln.style.visibility = off ? 'hidden' : ''; if (off) return;
    const x = Math.min(W - e.offsetWidth - 20, W / 2 + H * 0.3), y = Math.max(0, low + eh, Math.min(H - 46 - (fit - i) * eh, q.y - 22)); low = y;
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.classList.toggle('back', !q.seen);
    ln.setAttribute('d', `M${(x - 5).toFixed(1)} ${(y + 13).toFixed(1)}H${Math.max(q.x + 4, x - 20).toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`); ln.style.opacity = q.seen ? 1 : 0;
  });
}
function paintBody() {
  if (!body || ui.demo) return;
  body.shape(S.prof.sex, bodyFat()); body.skin(S.prof.skin); body.xray(S.prof.bones); body.veins(S.prof.veins, Cardio.score() ?? 0.25); evolve();
  if (Start.testing()) { const id = Start.exo(); body.heat(id ? lit(id) : {}); body.select(new Set()); return; }
  const sc = ui.screen, wide = innerWidth >= 900;
  const on = sc === 'live' && S.cardio.live, moving = on && on.run, bpm = moving ? CardioUI.pulse() : 0;
  body.active(sc === 'live' ? !!on && !on.lite : wide || ['body', 'run', 'end', 'hello'].includes(sc));
  /* le cœur suit l'effort du moment ; au calme, il bat au pouls de repos indiqué */
  body.pulse(on ? bpm || 96 : sc === 'run' ? resting() ? 118 : 138 : sc === 'end' ? 108 : S.cardio.rest || 62);
  body.mood(on ? { pant: moving ? Math.min(1, (bpm - 90) / 80) : 0.6 } : sc === 'run' && resting() ? { pant: 0.8, tired: 0.25, hips: S.active.cur % 2 ? 0 : 1 } : sc === 'end' ? { pant: 0.3 } : { tired: S.setup ? clamp01((70 - recovery().score) / 60) : 0 }); body.watch(sc === 'body' && ui.sel.size ? ui.last : null);
  if (sc === 'run' && S.active) {
    const done = {}, plan = {}; S.active.items.forEach(i => { const e = EXO[i.ex], add = (o, n) => { e.p.forEach(m => { o[m] = (o[m] || 0) + n; }); e.s.forEach(m => { o[m] = (o[m] || 0) + n * 0.4; }); }; add(done, i.log.length); add(plan, Math.max(i.sets, i.log.length)); });
    const h = {}; Object.keys(plan).forEach(m => { const x = done[m] / plan[m]; h[m] = x ? 0.2 + 0.8 * x * Math.min(1, plan[m] / 3) : 0; }); if (!resting()) lit(S.active.items[S.active.cur].ex, h);
    body.heat(h); body.select(new Set());
  } else if (sc === 'end') { body.heat(Object.fromEntries(Object.entries(ui.end.load).map(([m, n]) => [m, Math.min(1, 0.35 + n / 9)]))); body.select(new Set()); }
  /* la fatigue reste dans les violets et magentas : l'orange vif est réservé aux muscles choisis */
  else { body.heat(Object.fromEntries(Object.entries(heatMap()).map(([m, n]) => [m, n * 0.5]))); body.select(sc === 'body' ? ui.sel : new Set()); }
}
/* muscles du mouvement montré : principaux bien chauds, secondaires tièdes */
function lit(id, h = {}) { const e = EXO[id]; e.p.forEach(m => { h[m] = Math.max(h[m] || 0, 0.8); }); e.s.forEach(m => { h[m] = Math.max(h[m] || 0, 0.34); }); return h; }
/* repos en cours, ou prêt à être lancé (due) : il ne démarre jamais tout seul */
const resting = () => !!(S.active && (S.active.due || (S.active.timer && S.active.timer.k === 'rest')));
/* exercice qui suit le repos en cours */
const upNext = () => { const a = S.active, i = curItem(); return i.log.length >= i.sets ? a.items[a.cur + 1] : i; };
/* pendant la série, le personnage montre le mouvement ; au repos, il se relève, sauf entre deux étirements où il montre déjà le suivant */
function aim() {
  if (!body || ui.demo) return;
  if (ui.screen === 'test' || (ui.screen === 'hello' && Start.helloStep() === 'words')) { const id = ui.screen === 'test' ? Start.exo() : 'squat'; body.perform(id); if (!id) body.whole(0.3); return; }
  if (ui.screen === 'live') { const m = CardioUI.move(); body.perform(m); if (!m) body.whole(0.3); return; }
  if (ui.screen === 'run' && S.active && resting() && upNext() && isFlex(upNext().ex)) return body.perform(upNext().ex);
  if (ui.screen === 'run' && S.active && resting()) { body.perform(null); body.look(EXO[curItem().ex].p[0]); }
  else if (ui.screen === 'run' && S.active) body.perform(curItem().ex);
  else { body.perform(null); body.whole(); }
}

/* ---------- Affichage ---------- */
const SCREENS = {};
function go(screen) {
  /* en quittant les réglages : le programme suit les nouveaux jours, la durée et le niveau */
  if (ui.screen === 'prefs' && screen !== 'prefs' && S.plan && S.prof.auto && S.plan.sig !== planSig()) { applyEvos(evolutions().filter(x => x.id === 'setup')); toast(t('Programme adapté à tes réglages', 'Programme adapted to your settings')); }
  ui.screen = screen; render(); view.scrollTop = 0; aim(); if (ui.next) setTimeout(applyUpdate, 0); }
function render() {
  if (ui.screen !== 'end') XP.set(S.xp);
  app.dataset.screen = ui.screen; app.dataset.lite = ui.screen === 'live' && S.cardio.live && S.cardio.live.lite ? 1 : ''; app.dataset.step = ui.screen === 'hello' ? Start.helloStep() : ''; over.innerHTML = '';
  $('#hud').innerHTML = hud(); $('#nav').innerHTML = [['body', t('Corps', 'Body')], ['plan', t('Programme', 'Programme')], ['cardio', 'Cardio'], ['stats', t('Progression', 'Progress')], ['prefs', t('Réglages', 'Settings')]].map(([k, l]) => `<button type="button" data-act="tab" data-v="${k}" ${ui.screen === k ? 'aria-current="page"' : ''}>${l}${k === 'plan' && S.setup && pending().length ? `<i class="dot" aria-label="${t('évolution proposée', 'evolution suggested')}"></i>` : k === 'cardio' && S.cardio.live ? `<i class="dot" aria-label="${t('séance en cours', 'session in progress')}"></i>` : ''}</button>`).join('');
  view.innerHTML = SCREENS[ui.screen](); if (ui.screen === 'live') CardioUI.paint(); paintBody(); badge(); Tour.place();
}
function deadline() {
  if (S.paused) return [t('En pause', 'Paused'), false];
  const d = nextSlot(); if (!d) return [t('Aucun jour prévu', 'No day planned'), false];
  if (d !== iso() && Cardio.todaySlot()) return [t('Cardio aujourd’hui', 'Cardio today'), false];
  if (d !== iso()) return [t(`Prochaine : ${dayName(d)}`, `Next: ${dayName(d)}`), false];
  const n = clock(), left = 1440 - n.getHours() * 60 - n.getMinutes(); return [t(`Aujourd’hui, encore ${left >= 60 ? Math.floor(left / 60) + '\u00a0h' : left + '\u00a0min'}`, `Today, ${left >= 60 ? Math.floor(left / 60) + '\u00a0h' : left + '\u00a0min'} left`), true];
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
  if (!analysed()) return worked().length ? `<button type="button" class="vit" data-act="stat-tab" data-v="me"><span class="dim">${t('Analyse dans', 'Analysis in')}<br>${pl(NEED - worked().length, t('séance', 'session'), t('séances', 'sessions'))}</span></button>` : '';
  const weak = weakSpots().sort((a, b) => Body.VIEW[b.m][1] - Body.VIEW[a.m][1]); ui.tags = weak.map(w => w.m);
  return `<button type="button" class="vit" data-act="stat-tab" data-v="me" aria-label="${t('Mon profil', 'My profile')} : ${playerStats().map(x => `${x.n} ${x.v}`).join(', ')}">${playerStats().map(x => `<span>${x.n}<b class="num">${x.v}</b><i style="--v:${x.v / 100}"></i></span>`).join('')}</button>
    <svg class="leads" aria-hidden="true">${weak.map(() => '<path/>').join('')}</svg>${weak.map(w => `<button type="button" class="tag" data-act="weak" data-tag="${w.m}" data-v="${w.m}"><b>${tr(MUSCLE[w.m].n)}</b>${w.tag}</button>`).join('')}`;
}

/* Corps : choisir ses muscles, ou lancer la séance prévue */
SCREENS.body = () => {
  const ms = [...ui.sel], h = heatMap(); let c = '';
  if (ui.last) { const m = ui.last, r = Math.round((1 - (h[m] || 0)) * 100), L = muscleState()[m]; c = `<div class="callout"><b>${tr(MUSCLE[m].n)}</b><span class="dim">${t('Niveau', 'Level')} ${L.lvl}<br>${r >= 95 ? t('Récupéré', 'Recovered') : t(`Récupéré à ${r} %`, `${r}% recovered`)}</span></div>`; }
  over.innerHTML = c + scanner() + btn('flip', body && body.isBack() ? t('Voir la face', 'See front') : t('Voir le dos', 'See back'), 'txt flip');
  const same = k => ms.length === PRESETS[k][1].length && PRESETS[k][1].every(m => ui.sel.has(m));
  const chips = `<div class="opts">${Object.keys(PRESETS).map(k => opt('preset', k, tr(PRESETS[k][0]), same(k))).join('')}${opt('muscles', '', t('Liste des muscles', 'Muscle list'), false)}</div>`, run = CardioUI.homeLine(), first = Start.firstStep(), more = first || `<button type="button" data-act="special"><span class="dim">${t('En plus', 'Extra')}</span><b>${run ? t('Sauts, étirements', 'Jumps, stretches') : t('Explosif, étirements, sport', 'Power, stretching, sport')}</b></button>`, extra = `<div class="brief ${run ? 'pair' : ''}">${more}${run}</div>`;
  if (ms.length) {
    const tired = ms.filter(m => (h[m] || 0) > 0.5);
    return `<div class="tray">${chips}<div class="picked"><b>${esc(tr(sessionName(ms)))}</b>${tired.length ? `<br><span class="dim small">${t('Encore chaud : ', 'Still warm: ') + names(tired)}</span>` : ''}</div><div class="row">${btn('clear', t('Effacer', 'Clear'))}<div style="flex:3">${btn('make', t('Créer la séance', 'Build the session'), 'go')}</div></div></div>`;
  }
  const d = S.plan && S.plan.days[S.plan.idx];
  return `<div class="tray">${quests()}${extra}${S.sessions.length ? briefLine(d) : `<div class="brief duo"><button type="button" data-act="plan-sheet"><span class="dim">${t('Séance', 'Session')}</span><b>${t('Touche un muscle', 'Tap a muscle')}</b></button>${gearLine()}</div>`}${chips}${S.active ? btn('resume', t('Reprendre la séance en cours', 'Resume your session'), 'go') : CardioUI.homeGo() ? CardioUI.homeGo() : d ? btn('next', `<span>${t('Lancer : ', 'Start: ') + tr(d.n)}<br><small>${d.items.length} ${t('exercices', 'exercises')}, ${estimate(d.items)} min</small></span>`, 'go') : btn('plan-sheet', t('Créer mon programme', 'Build my programme'), 'go')}</div>`;
};

/* quêtes de la semaine, toujours visibles ; le détail s'ouvre en touchant */
const questLeft = () => daysLeft() > 1 ? t(`encore ${daysLeft()} jours`, `${daysLeft()} days left`) : t('dernier jour', 'last day');
function quests() {
  const q = weekContracts(), n = q.filter(c => c.done).length;
  return `<button type="button" class="quests" data-act="quests" aria-label="${t('Quêtes de la semaine', 'Weekly quests')} : ${q.map(c => `${tr(c.n)}, ${c.v}/${c.goal}`).join('. ')}"><span class="row between"><b>${t('Quêtes de la semaine', 'Weekly quests')}</b><span class="dim small">${n === q.length ? t('toutes remplies', 'all done') : questLeft()}</span></span><span class="q3">${q.map(c => `<span class="${c.done ? 'done' : ''}"><b class="num">${c.done ? c.goal : c.v}<small>/${c.goal}</small></b>${bar(c.done ? 1 : c.v / c.goal)}<em>${tr(c.s)}</em></span>`).join('')}</span></button>`;
}
const gearLine = () => `<button type="button" data-act="gear"><span class="dim">${t('Matériel', 'Equipment')}</span><b>${tr(PLACES[S.prof.place])}</b></button>`;
/* en un coup d'œil : l'objectif du jour et l'état de récupération */
const todays = d => adapt(d.items, eased()).items;
const meter = r => `<span class="st is-${r.state}">${r.score}</span>`;
function briefLine(d) {
  const r = recovery(), it = d && !S.active ? todays(d) : [];
  const ev = S.active ? [] : pending();
  return `${ev.length ? `<div class="brief"><button type="button" data-act="tab" data-v="plan"><span class="dim">${t('Évolution', 'Evolution')}</span><b class="amb">${tr(ev[0].n)}</b></button></div>` : it.length ? `<div class="brief"><button type="button" data-act="stat-tab" data-v="goals"><span class="dim">${t('Objectif', 'Goal')}</span><b>${todayAim(it)}</b></button></div>` : ''}<div class="brief duo"><button type="button" data-act="stat-tab" data-v="form"><span class="dim">${t('Récupération', 'Recovery')}</span><b>${meter(r)} ${tr(STATE[r.state])}</b></button>${gearLine()}</div>`;
}

/* Programme */
SCREENS.plan = () => {
  let h = `<h1>${t('Programme', 'Programme')}</h1>`; const week = CardioUI.week();
  if (!S.plan) return h + week + `<h2>${t('Pas encore de programme', 'No programme yet')}</h2><p class="dim" style="margin:8px 0 18px">${t(`Choisis les muscles et l’appli répartit le travail sur tes ${pl(S.prof.days.length, 'jour', 'jours')} par semaine.`, `Pick the muscles and the app spreads the work over your ${pl(S.prof.days.length, 'day', 'days')} a week.`)}</p>${btn('plan-sheet', t('Créer mon programme', 'Build my programme'), 'go')}`;
  const p = S.plan, d = p.days[p.idx];
  h = `<div class="tabs two" role="tablist">${[['road', t('Dans le temps', 'Over time')], ['work', t('Mes séances', 'My sessions')]].map(([k, n]) => `<button type="button" role="tab" aria-selected="${ui.plan === k}" data-act="plan-tab" data-v="${k}">${n}</button>`).join('')}</div>`;
  if (ui.plan === 'road') return h + evoCards() + roadView() + goalCurves() + (p.log && p.log.length ? `<section><h2>${t('Ce qui a évolué', 'What has changed')}</h2><ul class="exos">${p.log.map(x => `<li><b>${tr(x.n)}</b><span class="dim">${shortDay(+day(x.d))}</span></li>`).join('')}</ul>${p.prev ? btn('evo-undo', t('Annuler la dernière évolution', 'Undo the last change'), 'txt') : ''}</section>` : '');
  h += `<h1>${t('Cette semaine', 'This week')}</h1>` + week + `<div class="next"><p class="dim">${t('Prochaine séance', 'Next session')}</p><h2>${tr(d.n)}</h2>${exoList(d.items, 'plan-swap')}${gearNote()}${btn('next', t(`Démarrer, ${estimate(d.items)} min`, `Start, ${estimate(d.items)} min`), 'go')}</div>`;
  for (let k = 1; k < p.days.length; k++) { const i = (p.idx + k) % p.days.length, x = p.days[i]; h += `<details><summary>${tr(x.n)}<span class="dim">${x.items.length} ${t('exercices', 'exercises')}</span></summary><div class="inner">${exoList(x.items)}${btn('plan-pick', t('Faire celle-ci d’abord', 'Do this one first'), 'alt', `data-v="${i}"`)}</div></details>`; }
  return h + `<div class="row" style="margin-top:20px">${btn('replan', t('Autres exercices', 'Other exercises'))}${btn('plan-sheet', t('Changer les muscles', 'Change muscles'))}</div>`;
};

/* Feuille de route : une colonne par semaine. Blocs, séances et objectifs partagent le même axe ;
   la barre d'un objectif avance avec les résultats, la ligne claire marque aujourd'hui. Toucher une semaine affiche son détail. */
const shortDate = d => shortDay(+day(d), { day: 'numeric', month: 'short' });
const paceText = s => s.weeks >= 0.75 ? t(`En avance de ${pl(Math.round(s.weeks), 'semaine', 'semaines')}`, `${pl(Math.round(s.weeks), 'week', 'weeks')} ahead`) : s.weeks <= -1.5 ? t(`En retard de ${pl(Math.round(-s.weeks), 'semaine', 'semaines')}`, `${pl(Math.round(-s.weeks), 'week', 'weeks')} behind`) : t('Dans les temps', 'On track');
function roadView() {
  const R = roadmap(), n = R.n, x = v => (v / n * 100).toFixed(2) + '%', cur = R.weeks.findIndex(w => w.now), at = Math.max(0, Math.min(n - 1, ui.week === null ? cur : cur + ui.week)), W = R.weeks[at], months = R.weeks.map((w, i) => ({ i, m: day(w.d).getMonth(), d: w.d })).filter((w, i, l) => !i || l[i - 1].m !== w.m).filter((w, i, l) => !l[i + 1] || l[i + 1].i - w.i > 1);
  const month = d => day(d).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'fr-FR', { month: 'short' });
  const lanes = `<div class="axis" aria-hidden="true">${months.map(m => `<span style="left:${x(m.i)}">${month(m.d)}</span>`).join('')}</div>
    <div class="lane blocks" aria-hidden="true">${R.blocks.map(b => `<span class="${b.now ? 'now' : b.past ? 'past' : ''}" style="left:${x(b.a)};width:calc(${x(b.b - b.a)} - 2px)">${b.b - b.a >= 1.8 ? tr(b.n) : ''}</span>`).join('')}</div>
    <div class="lane ticks" aria-hidden="true">${R.weeks.map(w => `<span>${Array.from({ length: Math.min(7, Math.max(w.plan, w.done)) }, (_, k) => `<i class="${k < w.done ? 'on' : w.past ? 'off' : ''}"></i>`).join('')}</span>`).join('')}</div>
    ${R.weeks.some(w => w.cardio.plan || w.cardio.done.n) ? `<div class="lane ticks run" aria-hidden="true">${R.weeks.map(w => `<span>${Array.from({ length: Math.min(7, Math.max(w.cardio.plan, w.cardio.done.n)) }, (_, k) => `<i class="${k < w.cardio.done.n ? 'on' : ''}"></i>`).join('')}</span>`).join('')}</div>` : ''}
    ${R.goals.map(o => `<div class="lane goal" aria-hidden="true"><p><b>${tr(EXO[o.g.id].n)}</b><span>${setText(o.g.id, o.g)}</span></p><span class="rail" style="left:${x(o.a)};width:${x(o.b - o.a)}"><i style="width:${(o.s.v * 100).toFixed(1)}%"></i></span></div>`).join('')}`;
  const name = w => w.now ? t('Cette semaine', 'This week') : t(`Semaine du ${shortDate(w.d)}`, `Week of ${shortDate(w.d)}`);
  const days = WEEK.filter(d => S.prof.days.includes(d)).map(d => tr(DAYS[d]).slice(0, 3)).join(', '), aims = W.past ? [] : R.goals.filter(o => o.g.end >= W.d);
  const row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, inBlock = W.b ? W.b.now ? t(`semaine ${Math.min(W.b.len, W.b.w + at - cur)} sur ${W.b.len}`, `week ${Math.min(W.b.len, W.b.w + at - cur)} of ${W.b.len}`) : '' : '';
  return `<section class="first"><h1>${t('Feuille de route', 'Roadmap')}</h1><div class="road" style="--n:${n}"><i class="sel" style="left:${x(at)}"></i>${lanes}<i class="today" style="left:${x(R.today)}"></i><div class="hits">${R.weeks.map((w, i) => `<button type="button" data-act="week" data-v="${i - cur}" aria-pressed="${i === at}" aria-label="${name(w)}"></button>`).join('')}</div></div>
  <div class="wk" aria-live="polite"><div class="row between"><h3>${name(W)}</h3>${at === cur ? '' : btn('week', t('Revenir à aujourd’hui', 'Back to today'), 'txt small', 'data-v="0"')}</div><dl>${W.b ? row(t('Bloc', 'Block'), `<b>${tr(W.b.n)}</b>, ${W.b.lo} ${t('à', 'to')} ${W.b.hi} reps${W.past || !inBlock ? '' : `, ${inBlock}`}`) : ''}${row(t('Séances', 'Sessions'), W.past ? `<b>${pl(W.done, t('faite', 'done'), t('faites', 'done'))}</b>` : W.now ? t(`<b>${W.done} sur ${W.plan}</b>, ${days}`, `<b>${W.done} of ${W.plan}</b>, ${days}`) : `<b>${W.plan}</b>, ${days}`)}${W.cardio.plan || W.cardio.done.n ? row('Cardio', W.past ? `<b>${pl(W.cardio.done.n, t('faite', 'done'), t('faites', 'done'))}</b>, ${W.cardio.done.min} min` : W.now ? t(`<b>${W.cardio.done.n} sur ${Math.max(W.cardio.plan, W.cardio.done.n)}</b>, ${W.cardio.done.min} min`, `<b>${W.cardio.done.n} of ${Math.max(W.cardio.plan, W.cardio.done.n)}</b>, ${W.cardio.done.min} min`) : `<b>${W.cardio.plan}</b>, ${t('environ', 'about')} ${W.cardio.min} min${W.cardio.light ? t(', allégé', ', lighter') : ''}`) : ''}${W.light ? row(t('Rythme', 'Pace'), W.now ? t('semaine légère', 'light week') : t('reprise plus légère pour absorber le bloc précédent', 'lighter start to absorb the previous block')) : ''}${aims.map(o => row(tr(EXO[o.g.id].n), o.g.end <= W.end ? t(`but : <b>${setText(o.g.id, o.g)}</b>, le ${shortDate(o.g.end)}`, `goal: <b>${setText(o.g.id, o.g)}</b>, ${shortDate(o.g.end)}`) : t(`viser <b>${setText(o.g.id, goalAt(o.g, goalTime(o.g, W.end)))}</b>`, `aim for <b>${setText(o.g.id, goalAt(o.g, goalTime(o.g, W.end)))}</b>`))).join('')}</dl></div>
  <p class="dim small">${t('Touche une semaine pour son détail. Ligne claire : aujourd’hui.', 'Tap a week for details. Light line: today.')}${S.goals.length ? ' ' + t('Si la barre d’un objectif la dépasse, tu es en avance.', 'If a goal bar goes past it, you are ahead.') : ''}</p></section>`;
}
/* Trajectoire de chaque objectif : en pointillé le chemin prévu, en plein ce qui est fait */
function goalCurves() {
  const cs = getComputedStyle(view), w = Math.max(240, Math.floor(view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))), H = 116, x0 = 6, x1 = w - 8, y0 = H - 24, y1 = 20, f = v => v.toFixed(1);
  const one = g => {
    const s = goalPace(g), T = goalTrail(g), X = d => x0 + (x1 - x0) * goalTime(g, d), Y = v => y0 - (y0 - y1) * Math.max(-0.05, Math.min(1.08, v)), now = X(iso()), L = T[T.length - 1], line = T.map((p, i) => `${i ? `H${f(X(p.d))}V` : `M${f(X(p.d))} `}${f(Y(p.v))}`).join('') + `H${f(now)}`, n = tr(EXO[g.id].n);
    return `<article class="goalc"><div class="row between"><h3>${n}</h3><span class="pace ${s.weeks <= -1.5 ? 'late' : ''}">${paceText(s)}</span></div>
      <svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(`${n}. ${paceText(s)}. ${Math.round(s.v * 100)} %`)}"><line class="gl" x1="${x0}" x2="${x1}" y1="${y0}" y2="${y0}"/><path class="way" d="M${x0} ${y0}L${x1} ${y1}"/><line class="nowl" x1="${f(now)}" x2="${f(now)}" y1="${y1 - 8}" y2="${y0}"/><path class="area" d="${line}V${y0}H${x0}Z"/><path class="ln" d="${line}"/><circle class="pt" cx="${f(now)}" cy="${f(Y(L.v))}" r="5"/><circle class="aimpt" cx="${x1}" cy="${y1}" r="5"/>
      <text class="ax" x="${x0}" y="${H - 6}">${shortDate(g.start)}</text><text class="ax" x="${x1}" y="${H - 6}" text-anchor="end">${shortDate(g.end)}</text></svg>
      <dl class="trio"><div><dt>${t('Départ', 'Start')}</dt><dd>${setText(g.id, { w: g.w0, r: g.r0 })}</dd></div><div><dt>${t('Meilleure série', 'Best set')}</dt><dd class="you">${setText(g.id, L.set)}</dd></div><div><dt>${t('But', 'Goal')}</dt><dd>${setText(g.id, g)}</dd></div></dl>
      <p class="dim small">${s.eta ? s.eta <= iso() ? t('Tu y es presque.', 'You are almost there.') : t(`À ce rythme, atteint vers le ${shortDay(+day(s.eta))}.`, `At this pace, reached around ${shortDay(+day(s.eta))}.`) : s.time > 0.12 ? t('Pas encore de hausse. L’échéance recalcule l’objectif, sans pénalité.', 'No rise yet. The goal is worked out again at the deadline, at no cost.') : t('Vient de commencer.', 'Just started.')}</p></article>`;
  };
  return `<section><h2>${t('Mes objectifs', 'My goals')}</h2>${S.goals.length ? `<p class="key small"><span><i class="solid"></i>${t('Toi', 'You')}</span><span><i class="dash"></i>${t('Chemin prévu', 'Planned path')}</span></p>${S.goals.map(one).join('')}` : `<p class="dim">${t('Ils se fixent tout seuls dès qu’un exercice a été fait deux fois, au rythme réaliste de ton niveau.', 'They are set automatically once an exercise has been done twice, at a realistic pace for your level.')}</p>`}
    <div class="row" style="margin-top:14px">${S.sessions.length && S.goals.length < 5 ? btn('goal-add', t('Ajouter un objectif', 'Add a goal')) : ''}${S.goals.length ? btn('stat-tab', t('Gérer', 'Manage'), 'alt', 'data-v="goals"') : ''}</div></section>
    ${S.won.length ? `<section><h2>${t('Déjà atteints', 'Already reached')}</h2><ul class="exos">${S.won.slice(0, 6).map(g => `<li><b>${tr(EXO[g.id].n)}</b><span class="dim">${shortDate(g.at)}</span><span class="q">${setText(g.id, g)}</span></li>`).join('')}</ul></section>` : ''}`;
}
const evoCards = () => pending().slice(0, 3).map(e => `<div class="evo"><h3>${tr(e.n)}</h3><p class="dim">${tr(e.why)}</p><div class="row">${btn('evo-no', t('Pas maintenant', 'Not now'), 'alt', `data-v="${esc(e.id)}"`)}${btn('evo-go', t('Appliquer', 'Apply'), 'alt yes', `data-v="${esc(e.id)}"`)}</div></div>`).join('');
/* exercices remplacés faute de matériel */
const gearNote = () => { const n = S.plan.days[S.plan.idx].items.filter(i => i.o).length; return `<div class="row between gear"><span class="dim small">${t('Matériel : ', 'Equipment: ')}${tr(PLACES[S.prof.place]).toLowerCase()}${n ? t(`, ${pl(n, 'exercice adapté', 'exercices adaptés')}`, `, ${pl(n, 'exercise adapted', 'exercises adapted')}`) : ''}</span>${btn('gear', t('Changer', 'Change'), 'txt small')}</div>`; };

/* Progression : profil du joueur, courbes, carnet */
SCREENS.stats = () => `<div class="tabs" role="tablist">${[['me', t('Profil', 'Profile')], ['goals', t('Objectifs', 'Goals')], ['form', t('Forme', 'Recovery')], ['curves', t('Courbes', 'Charts')], ['log', t('Carnet', 'Logbook')]].map(([k, n]) => `<button type="button" role="tab" aria-selected="${ui.stat === k}" data-act="stat-tab" data-v="${k}">${n}</button>`).join('')}</div>${STATS[ui.stat]()}`;
const STATS = {};
STATS.me = () => {
  const l = levelOf(S.xp), b = xpFor(l + 1), r = rankAt(l), weak = weakSpots(), left = NEED - worked().length, tier = strengthTier(), up = S.prof.lvl < 3 && S.sessions.length >= [24, 90][S.prof.lvl - 1] && (!tier || tier.r >= [0.5, 0.85][S.prof.lvl - 1]);
  return `<h1>${tr(rankOf(l))}</h1><p class="dim" style="margin-top:6px">${t(`Niveau ${l}. Encore ${nb(b - S.xp)} XP avant le suivant.`, `Level ${l}. ${nb(b - S.xp)} XP to the next one.`)}</p>${xpBar('big')}
  <div class="row between"><span class="dim small">${r < 6 ? t(`Évolution au niveau ${r * 5 + 6}`, `Evolves at level ${r * 5 + 6}`) : t('Dernière évolution atteinte', 'Final evolution reached')}</span>${btn('ranks', t('Voir les évolutions', 'See the evolutions'), 'txt small" style="white-space:nowrap')}</div>
  <section><h2>${t('Tes stats', 'Your stats')}</h2>${left > 0 ? `<p class="dim">${t(`L’appli a besoin de ${pl(left, 'séance', 'séances')} de plus pour t’analyser.`, `The app needs ${pl(left, 'more session', 'more sessions')} to analyse you.`)}</p>` : `<ul class="marks">${playerStats().map(x => `<li><span>${x.n}</span>${bar(x.v / 100)}<b class="num">${x.v}</b><small>${x.d}</small></li>`).join('')}</ul>`}</section>
  ${left > 0 ? '' : `<section><h2>${t('Points faibles', 'Weak spots')}</h2>${weak.length ? `<ul class="weak">${weak.map(w => `<li><b>${tr(MUSCLE[w.m].n)}</b><p>${w.why}</p><p class="dim">${w.fix}</p></li>`).join('')}</ul>${btn('boost', t('Créer une séance ciblée', 'Build a targeted session'), 'go')}<p class="dim small" style="margin-top:10px">${t('Les prochaines séances générées leur donnent déjà la priorité.', 'The next generated sessions already give them priority.')}</p>` : `<p class="dim">${t('Aucun muscle en retard sur les 4 dernières semaines. Continue comme ça.', 'No muscle lagging over the last 4 weeks. Keep going.')}</p>`}</section>`}
  ${up ? `<section><h2>${t('Tu as changé de catégorie', 'You have outgrown your level')}</h2><p class="dim" style="margin-bottom:14px">${t(`Tes séances et tes charges correspondent maintenant au niveau ${tr(LEVELS[S.prof.lvl]).toLowerCase()} : plus d’exercices et plus de séries.`, `Your sessions and loads now match the ${tr(LEVELS[S.prof.lvl]).toLowerCase()} level: more exercises and more sets.`)}</p>${btn('lvl', t('Passer au niveau ', 'Move up to ') + tr(LEVELS[S.prof.lvl]).toLowerCase(), 'alt wide', `data-v="${S.prof.lvl + 1}"`)}</section>` : ''}
  ${Start.card()}
  <section><h2>${t('Ton gabarit', 'Your build')}</h2>${sized() ? `${tier ? `<p style="margin-bottom:12px">${t(`Force : <b>${tr(tier.n).toLowerCase()}</b> à ${nb(S.prof.kg)} kg pour ${S.prof.cm} cm.`, `Strength: <b>${tr(tier.n).toLowerCase()}</b> at ${nb(S.prof.kg)} kg and ${S.prof.cm} cm.`)} <span class="dim">${tier.next ? t(`Palier suivant : ${tr(tier.next[1]).toLowerCase()}.`, `Next step: ${tr(tier.next[1]).toLowerCase()}.`) : ''}</span></p>` : ''}${tips()}${btn('size', t('Modifier poids et taille', 'Change weight and height'), 'txt')}` : `<p class="dim" style="margin-bottom:14px">${t('Avec ton poids et ta taille, l’appli estime tes charges de départ et situe ta force.', 'With your weight and height, the app estimates your starting loads and places your strength.')}</p>${btn('size', t('Ajouter poids et taille', 'Add weight and height'), 'alt wide')}`}</section>`;
};
const tips = () => `<dl class="tips">${bodyTips().map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

/* Objectifs : la prochaine séance, la semaine, puis les 8 prochaines semaines */
const dealOf = c => dealRow(tr(c.n), `<span class="dim">${c.done ? t('Remplie', 'Done') : `${c.v}/${c.goal}`}</span>`, `<span class="dim small">+${c.xp} XP</span>`, c.v / c.goal, c.done) + '</div>';
const dealRow = (title, right, sub, v, done) => `<div class="deal ${done ? 'done' : ''}"><div class="row between"><b>${title}</b>${right}</div>${sub}${bar(v)}`;
STATS.goals = () => {
  const d = S.plan && S.plan.days[S.plan.idx], it = d ? todays(d) : [], wk = monday(iso()), week = S.sessions.filter(s => s.date >= wk), vol = {}; week.forEach(s => Object.entries(loadOf(s.ex)).forEach(([m, n]) => { vol[m] = (vol[m] || 0) + n; }));
  const ms = watched().slice().sort((a, b) => MUSCLE[b].big - MUSCLE[a].big), cut = eased() ? 0.6 : 1, aimOf = m => Math.max(1, Math.round(targetOf(m) * cut)), ok = ms.filter(m => (vol[m] || 0) >= aimOf(m) * 0.95).length;
  const long = g => {
    const s = goalState(g), n = tr(EXO[g.id].n), wks = pl(Math.ceil(s.left / 7), t('semaine', 'week'), t('semaines', 'weeks')), p = Math.round(s.v * 100);
    return dealRow(n, btn('goal-drop', t('Retirer', 'Remove'), 'txt small', `data-v="${g.id}" aria-label="${t('Retirer', 'Remove')} ${esc(n)}"`), `<p class="to"><span class="dim">${setText(g.id, { w: g.w0, r: g.r0 })}</span><b class="num">${setText(g.id, g)}</b></p>`, s.v)
      + `<p class="dim small" style="margin-top:6px">${t(`Fait à ${p} %, encore ${wks}. `, `${p}% done, ${wks} left. `)}${s.late ? t('Un peu en retard, rien de grave : il sera recalculé à l’échéance.', 'A little behind, no harm: it is worked out again at the deadline.') : t('Dans les temps.', 'On track.')}</p></div>`;
  };
  return `<h1>${t('Objectifs', 'Goals')}</h1>
  <section><h2>${t('Prochaine séance', 'Next session')}</h2>${d ? `<p class="dim">${tr(d.n)}. ${t(`Garde ${eased() ? '3 ou 4' : '1 à 3'} reps en réserve à chaque série.`, `Keep ${eased() ? '3 or 4' : '1 to 3'} reps in reserve on every set.`)}</p>${aimList(it)}${btn('next', t('Préparer la séance', 'Get ready'), 'go')}` : `<p class="dim" style="margin-bottom:14px">${t('Crée un programme pour avoir un objectif par exercice.', 'Build a programme to get a goal for each exercise.')}</p>${btn('plan-sheet', t('Créer mon programme', 'Build my programme'), 'go')}`}</section>
  <section><h2>${t('Quêtes de la semaine', 'Weekly quests')}</h2>${weekContracts().map(dealOf).join('')}
    <details><summary>${t('Séries par muscle', 'Sets per muscle')}<span class="dim">${t(`${ok} sur ${ms.length} au but`, `${ok} of ${ms.length} on target`)}</span></summary><div class="inner"><ul class="mus">${ms.map(m => `<li><span>${tr(MUSCLE[m].n)}</span>${bar((vol[m] || 0) / aimOf(m))}<span class="dim small">${Math.round(vol[m] || 0)}/${aimOf(m)}</span></li>`).join('')}</ul></div></details></section>
  <section><h2>${t('Sur 8 semaines', 'Over 8 weeks')}</h2>${S.goals.length ? S.goals.map(long).join('') : `<p class="dim">${t('Ils se fixent tout seuls dès qu’un exercice a été fait deux fois, au rythme réaliste de ton niveau.', 'They are set automatically once an exercise has been done twice, at a realistic pace for your level.')}</p>`}${S.sessions.length && S.goals.length < 5 ? `<div style="margin-top:14px">${btn('goal-add', t('Ajouter un objectif', 'Add a goal'), 'alt wide')}</div>` : ''}</section>`;
};
/* objectif chiffré de chaque exercice et ce qui change par rapport à la dernière fois */
const aimList = (items, from = '') => `<ul class="exos aims">${items.map(i => { const s = suggest(i), e = EXO[i.ex]; return `<li>${exoName(i.ex, s.k === 'new' ? names(e.p) : s.why, from)}${dose(i)}</li>`; }).join('')}</ul>${items.some(i => isLoaded(EXO[i.ex]) && suggest(i).k === 'new') ? `<p class="dim small" style="margin:-4px 0 14px">${sized() ? t('Première fois : charge estimée pour ton gabarit. Ajuste dès la première série si c’est trop lourd ou trop léger.', 'First time: load estimated for your build. Adjust from the first set if it is too heavy or too light.') : t('Première fois : prends une charge avec laquelle tu pourrais faire 3 reps de plus.', 'First time: pick a load that would leave you 3 reps in reserve.')}</p>` : ''}`;

/* Forme : récupération, charge de travail, douleurs */
const whyList = r => `<ul class="weak">${r.why.map(w => `<li><p>${w.txt}</p><p class="dim">${w.fix}</p></li>`).join('')}</ul>`;
function painPick() {
  const on = Object.values(S.pain), old = on.some(d => d <= addDays(iso(), -7));
  return `<div class="opts">${Object.keys(ZONES).map(z => opt('pain', z, tr(ZONES[z].n), S.pain[z])).join('')}</div>${on.length ? `<p class="${old ? 'hot' : 'dim'} small" style="margin-top:10px">${old ? t('Cette douleur dure depuis plus d’une semaine : fais-la examiner par un médecin ou un kiné.', 'This pain has lasted over a week: have it checked by a doctor or physiotherapist.') : t('Douleur vive, gonflement ou gêne qui dure plus d’une semaine : arrête et consulte.', 'Sharp pain, swelling or discomfort lasting over a week: stop and see a professional.')}</p>` : ''}`;
}
STATS.form = () => {
  Chart.reset(); const r = recovery(), h = heatMap(), cs = getComputedStyle(view), w = Math.floor(view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), load = weeklyLoad(), warm = ALL.filter(m => (h[m] || 0) > 0.12).sort((a, b) => h[b] - h[a]), left = eased() ? Math.round((+day(S.light) - +day(iso())) / DAY) + 1 : 0;
  return `<h1>${tr(STATE[r.state])}</h1><p class="lead" style="margin-top:14px"><b class="num">${r.score}</b><span class="dim">${t('de récupération', 'recovery')}<br>${t('sur 100', 'out of 100')}</span></p>${bar(r.score / 100)}
  ${r.why.length ? `<section><h2>${t('Pourquoi', 'Why')}</h2>${whyList(r)}</section>` : `<p style="margin-top:16px">${S.sessions.length ? t('Aucun signe de surmenage.', 'No sign of overtraining.') : t('Rien à signaler pour l’instant.', 'Nothing to report for now.')}</p>`}
  ${r.known ? '' : `<p class="dim" style="margin-top:12px">${t('Il faut environ 3 semaines de séances pour connaître ta charge habituelle. D’ici là, fie-toi d’abord à tes sensations.', 'It takes about 3 weeks of sessions to learn your usual load. Until then, trust how you feel first.')}</p>`}
  <section><h2>${t('Semaine légère', 'Light week')}</h2><p class="dim" style="margin-bottom:14px">${left ? t(`En cours, encore ${pl(left, 'jour', 'jours')} : 40 % de séries en moins, 10 % de charge en moins. Ta série continue.`, `Running, ${pl(left, 'day', 'days')} left: 40% fewer sets, 10% less load. Your streak goes on.`) : t('Sept jours avec 40 % de séries en moins et 10 % de charge en moins. À faire toutes les 5 à 8 semaines, ou dès que la récupération baisse.', 'Seven days with 40% fewer sets and 10% less load. Do it every 5 to 8 weeks, or as soon as recovery drops.')}</p>${btn('light', left ? t('Arrêter la semaine légère', 'End the light week') : t('Lancer une semaine légère', 'Start a light week'), 'alt wide')}</section>
  <section><h2>${t('Douleurs', 'Pain')}</h2><p class="dim" style="margin-bottom:12px">${t('Les exercices qui sollicitent la zone sont remplacés tant qu’elle est cochée.', 'Exercises that load the area are replaced while it is ticked.')}</p>${painPick()}</section>
  ${load.length > 1 ? `<section><h2>${t('Charge par semaine', 'Load per week')}</h2><p class="dim" style="margin-bottom:8px">${t('Séries et minutes de cardio, pondérées par l’effort. Une hausse brusque augmente le risque de blessure.', 'Sets and cardio minutes, weighted by effort. A sudden jump raises the risk of injury.')}</p>${Chart.make(load, { w, fmt: v => `${nb(v)} points`, tick: nb, label: t('Charge par semaine', 'Load per week'), bars: true, note: t('La semaine en cours est en plus clair.', 'The current week is lighter.') })}</section>` : ''}
  ${warm.length ? `<section><h2>${t('Muscles encore fatigués', 'Muscles still tired')}</h2><ul class="mus">${warm.map(m => `<li><span>${tr(MUSCLE[m].n)}</span>${bar(1 - h[m])}<span class="dim small">${Math.round((1 - h[m]) * 100)}${t(' %', '%')}</span></li>`).join('')}</ul></section>` : ''}
  <p class="dim small" style="margin-top:28px">${t('Ce score est une estimation tirée de tes séances et de tes réponses. Il ne remplace pas l’avis d’un médecin ou d’un kiné.', 'This score is an estimate based on your sessions and answers. It does not replace a doctor or physiotherapist.')}</p>`;
};

const RANGES = { 5: ['1 mois', '1 month'], 13: ['3 mois', '3 months'], 26: ['6 mois', '6 months'], 0: ['Tout', 'All'] };
const METRICS = {
  kg:  { n: ['Charge', 'Load'], f: v => `${kg(v)} kg`, ok: e => isLoaded(e) },
  max: { n: ['Max estimé', 'Estimated max'], f: v => `${kg(v)} kg`, ok: e => isLoaded(e) && e.u === 'r' },
  top: { n: ['Meilleure série', 'Best set'], f: (v, e) => `${nb(v)} ${e.u === 's' ? 's' : 'reps'}`, ok: () => true },
  sum: { n: ['Total', 'Total'], f: (v, e) => `${nb(v)} ${e.u === 's' ? 's' : 'reps'}`, ok: () => true }
};
STATS.curves = () => {
  Chart.reset(); if (!regular().some(lifted)) return `<h1>${t('Courbes', 'Charts')}</h1><p class="dim" style="margin-top:8px">${t('Elles se tracent dès ta deuxième séance.', 'They appear from your second session.')}</p>`;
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
  const ids = [...new Set(regular().reverse().flatMap(s => s.ex.map(x => x.id)))].filter(id => !isFlex(id)); if (!ids.includes(ui.exo)) ui.exo = ids.find(i => exoSeries(i).length > 1) || ids[0];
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
  const today = iso(), start = addDays(monday(today), -77), by = {}, heat = heatMap(), lv = muscleState();
  const run = {}; S.sessions.forEach(s => { const n = s.ex.reduce((n, e) => n + e.sets.length, 0); if (n) by[s.date] = (by[s.date] || 0) + n; if (s.cardio) run[s.date] = (run[s.date] || 0) + Math.round(s.cardio.s / 60); });
  const ramp = ['#3F2A93', '#A3248F', '#E84A4A', '#FF8A3A'], cells = Array.from({ length: 84 }, (_, i) => { const d = addDays(start, i), n = by[d]; return `<i class="${d > today ? 'future' : ''} ${d === today ? 'today' : ''} ${run[d] ? n ? 'both' : 'run' : ''}" ${n ? `style="background-color:${ramp[Math.min(3, Math.floor(Math.max(0, n - 3) / 5))]}"` : ''} ${n || run[d] ? `title="${d} : ${[n ? t(`${n} séries`, `${n} sets`) : '', run[d] ? `cardio ${run[d]} min` : ''].filter(Boolean).join(', ')}"` : ''}></i>`; }).join('');
  const recs = [...new Set(S.sessions.slice().reverse().flatMap(s => s.ex.map(e => e.id)))].map(id => ({ id, b: bestOf(id) })).filter(r => r.b);
  const recList = l => `<ul class="exos">${l.map(r => `<li><b>${tr(EXO[r.id].n)}</b><span class="q">${setText(r.id, r.b.set)}</span></li>`).join('')}</ul>`;
  const kgs = tonnage();
  return `<div class="facts" style="margin-top:0"><div><b class="num">${nb(S.sessions.length)}</b><span>${t('séances', 'sessions')}</span></div><div><b class="num">${nb(S.streak.best)}</b><span>${t('meilleure série', 'best streak')}</span></div><div><b class="num">${kgs >= 1e4 ? (kgs / 1000).toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 1 }) : nb(kgs)}</b><span>${kgs >= 1e4 ? t('tonnes soulevées', 'tonnes lifted') : t('kg soulevés', 'kg lifted')}</span></div></div>
  <section><h2>${t('12 dernières semaines', 'Last 12 weeks')}</h2><div class="grid" role="img" aria-label="${t('Séances par jour sur 12 semaines', 'Sessions per day over 12 weeks')}">${cells}</div>${Object.keys(run).length ? `<p class="wkey small" style="margin-top:12px"><span><i class="done"></i>${t('Muscu', 'Lifting')}</span><span><i class="run done"></i>Cardio</span></p>` : ''}</section>
  <section><h2>${t('Niveau des muscles', 'Muscle levels')}</h2><p class="dim" style="margin:-6px 0 10px">${t('De 1 à 20. Ça monte vite au début, puis lentement, et recule après 10 jours sans travailler le muscle.', 'From 1 to 20. It rises fast at first, then slowly, and drops after 10 days without training the muscle.')}</p><ul class="mus">${ALL.slice().sort((x, y) => lv[y].x - lv[x].x).map(m => `<li><span>${tr(MUSCLE[m].n)}</span>${bar(lv[m].x)}<span class="dim small">${lv[m].lvl}${lv[m].trend < 0 ? t(', en recul', ', dropping') : (heat[m] || 0) > 0.3 ? t(', chaud', ', warm') : ''}</span></li>`).join('')}</ul></section>
  ${recs.length ? `<section><h2>${t('Records', 'Records')}</h2>${recList(recs.slice(0, 5))}${recs.length > 5 ? `<details><summary>${t('Tous les records', 'All records')}<span class="dim">${recs.length}</span></summary><div class="inner">${recList(recs.slice(5))}</div></details>` : ''}</section>` : ''}
  <section><h2>${t('Badges', 'Badges')}</h2><ul class="badges">${Object.entries(BADGES).map(([k, x]) => `<li class="${S.badges[k] ? 'on' : 'off'}"><b>${tr(x[0])}</b>${tr(x[1])}</li>`).join('')}</ul></section>
  ${S.sessions.length ? `<section><h2>${t('Historique', 'History')}</h2>${S.sessions.map((s, i) => ({ s, i })).reverse().slice(0, 40).map(({ s, i }) => `<details><summary>${esc(Array.isArray(s.n) ? tr(s.n) : t('Séance', 'Session'))}<span class="dim">${day(s.date).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' })}, ${mins(s.dur)}</span></summary><div class="inner">${s.cardio ? CardioUI.history(s) : `<ul class="exos">${s.ex.map(e => `<li><b>${tr(EXO[e.id].n)}</b><span></span><span class="dim">${e.sets.map(k => setText(e.id, k)).join(', ')}</span></li>`).join('')}</ul>`}${btn('del-session', t('Supprimer cette séance', 'Delete this session'), 'txt danger small', `data-v="${i}"`)}</div></details>`).join('')}</section>` : ''}`;
};

/* Réglages et premier lancement partagent les mêmes champs */
const F = {
  eq: () => `<div class="opts even" role="group" aria-label="${t('Lieu', 'Place')}" style="margin-bottom:18px">${Object.keys(PLACES).map(k => opt('place', k, tr(PLACES[k]), S.prof.place === k)).join('')}</div><div class="opts">${opt('eq', '', t('Aucun, poids du corps', 'None, bodyweight'), !S.prof.eq.length)}${Object.keys(EQUIP).map(k => opt('eq', k, tr(EQUIP[k]), S.prof.eq.includes(k))).join('')}</div>`,
  auto: () => `<div class="opts wide">${opt('auto', 1, t('Automatique', 'Automatic'), S.prof.auto, t('Les exercices qui stagnent changent tout seuls. Les jours et les blocs te sont toujours proposés.', 'Stalled exercises change by themselves. Days and blocks are always suggested first.'))}${opt('auto', '', t('Me demander', 'Ask me'), !S.prof.auto, t('Rien ne change sans ton accord.', 'Nothing changes without your say.'))}</div>`,
  lvl: () => `<div class="opts even">${LEVELS.map((l, i) => opt('lvl', i + 1, tr(l), S.prof.lvl === i + 1)).join('')}</div>`,
  goal: () => `<div class="opts wide">${Object.entries(GOALS).map(([k, g]) => opt('goal', k, tr(g.n), S.prof.goal === k, tr(g.d))).join('')}</div>`,
  days: () => `<div class="opts even">${WEEK.map(d => `<button type="button" class="opt" data-act="day" data-v="${d}" aria-pressed="${S.prof.days.includes(d)}" aria-label="${tr(DAYS[d])}">${tr(DAYS[d]).slice(0, 2)}</button>`).join('')}</div>`,
  hour: () => `<input type="time" data-set="hour" value="${esc(S.prof.hour)}" aria-label="${t('Heure d’entraînement', 'Training time')}">`,
  size: () => `<div class="row size"><label>${t('Poids, en kg', 'Weight, in kg')}<input type="number" inputmode="decimal" min="30" max="250" step="any" data-set="kg" value="${S.prof.kg || ''}"></label><label>${t('Taille, en cm', 'Height, in cm')}<input type="number" inputmode="numeric" min="120" max="230" data-set="cm" value="${S.prof.cm || ''}"></label></div><div id="tips">${tips()}</div>`,
  min: () => `<div class="opts even">${[20, 30, 45, 60, 75].map(m => opt('min', m, m, S.prof.min === m)).join('')}</div>`,
  notif: () => {
    const ok = canNotify(), refused = 'Notification' in window && Notification.permission === 'denied';
    const site = !('Notification' in window) ? (isIOS && !standalone ? t('Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil : Partager, puis Sur l’écran d’accueil. Ouvre-la depuis son icône et reviens ici.', 'On iPhone, first add the app to your home screen: Share, then Add to Home Screen. Open it from its icon and come back here.') : t('Ce navigateur ne prend pas en charge les notifications.', 'This browser does not support notifications.')) : refused ? t('Les notifications sont bloquées. Autorise-les dans les réglages du téléphone ou du navigateur.', 'Notifications are blocked. Allow them in your phone or browser settings.') : ok ? t('Actives : fin de repos et rappel du jour, tant que l’appli reste ouverte en arrière-plan.', 'On: end of rest and daily reminder, as long as the app stays open in the background.') : t('Fin de repos et rappel du jour, tant que l’appli reste ouverte en arrière-plan.', 'End of rest and daily reminder, as long as the app stays open in the background.');
    return `<p class="dim">${t('Le calendrier du téléphone te prévient même quand l’appli est fermée : 30 minutes avant, puis à l’heure dite.', 'Your phone calendar alerts you even when the app is closed: 30 minutes before, then on time.')}</p><div class="stack"><div class="row">${btn('ics', t('Calendrier', 'Calendar'))}${btn('gcal', 'Google Agenda')}</div><p class="dim">${site}</p>${'Notification' in window && !ok && !refused ? btn('notif', t('Activer les notifications', 'Turn on notifications')) : ''}</div>`;
  }
};
Object.assign(F, Start.fields);
const field = (title, html, hint = '') => `<div class="field"><h3>${title}</h3>${hint ? `<p class="dim">${hint}</p>` : ''}${html}</div>`;
SCREENS.prefs = () => `<h1>${t('Réglages', 'Settings')}</h1>
  ${field(t('Jours d’entraînement', 'Training days'), F.days(), t('Chaque jour coché est un rendez-vous pour ta série. Venir la veille compte aussi.', 'Each ticked day is an appointment for your streak. Coming the day before counts too.'))}
  ${field(t('Heure', 'Time'), F.hour())}${field(t('Rappels', 'Reminders'), F.notif())}
  ${field(t('Mon avatar', 'My avatar'), btn('look', t('Silhouette, squelette, réseau cardio', 'Figure, skeleton, blood vessels')))}
  ${field(t('Poids et taille', 'Weight and height'), F.size(), t('Facultatif. Sert à estimer tes charges et à choisir des exercices adaptés, rien ne quitte l’appareil.', 'Optional. Used to estimate your loads and pick suitable exercises, nothing leaves the device.'))}
  ${field(t('Matériel', 'Equipment'), F.eq(), t('Un jeu par lieu. Le programme s’adapte dès que tu changes.', 'One set per place. The programme adapts as soon as you change it.'))}${field(t('Évolution du programme', 'Programme evolution'), F.auto())}${field(t('Durée d’une séance, en minutes', 'Session length, in minutes'), F.min())}${field(t('Niveau', 'Level'), F.lvl())}${field(t('Objectif', 'Goal'), F.goal())}
  ${field(t('Mon sport', 'My sport'), F.sport(), t('Le programme y ajoute les sauts et les muscles qui lui servent.', 'The programme adds the jumps and muscles it calls for.'))}${field(t('Avant et après la séance', 'Before and after the session'), F.extra(), t('Environ 3 minutes chacun, enchaînés par l’appli.', 'About 3 minutes each, run by the app.'))}
  ${field(t('Test de départ', 'Starting test'), btn('test', S.testing ? t('Reprendre le test', 'Resume the test') : S.tests.length ? t('Refaire le test', 'Take it again') : t('Faire le test, 10 min', 'Take the test, 10 min')))}
  ${field(t('Pause', 'Pause'), btn('pause', S.paused ? t('Reprendre la série', 'Resume the streak') : t('Mettre la série en pause', 'Pause the streak')), t('Maladie, blessure, vacances : la série se fige et ne casse pas.', 'Illness, injury, holidays: the streak freezes and does not break.'))}
  ${field(t('Aide', 'Help'), `<div class="row">${btn('guide', t('Guide', 'Guide'))}${btn('tour-again', t('Revoir le tutoriel', 'Replay the tutorial'))}</div>`)}
  ${field(t('Son et langue', 'Sound and language'), `<div class="opts">${opt('sound', '', S.prof.sound ? t('Son activé', 'Sound on') : t('Son coupé', 'Sound off'), S.prof.sound)}${opt('lang', 'fr', 'Français', LANG === 'fr')}${opt('lang', 'en', 'English', LANG === 'en')}</div>`)}
  ${field(t('Données', 'Data'), `<div class="stack"><div class="row">${btn('export', t('Sauvegarder', 'Back up'))}${btn('import', t('Restaurer', 'Restore'))}</div>${btn('copies', t('Copies automatiques', 'Automatic copies'), 'alt wide')}<p class="dim">${outside()} ${t(`Version ${APP}, mise à jour automatique.`, `Version ${APP}, updates automatically.`)}</p>${btn('wipe', t('Tout effacer', 'Erase everything'), 'txt danger')}</div>`, t('Tout reste sur cet appareil, et une mise à jour n’efface rien. En revanche, supprimer l’icône de l’appli ou vider le navigateur efface tout, copies comprises : garde un fichier ailleurs.', 'Everything stays on this device, and an update erases nothing. But deleting the app icon or clearing the browser erases everything, copies included: keep a file elsewhere.'))}
  <p class="dim small" style="margin-top:28px">${t('En cas de douleur ou de problème de santé, demande l’avis d’un médecin avant de t’entraîner.', 'If you have pain or a health condition, ask a doctor before training.')}</p>`;

const shortDay = (d, o = { day: 'numeric', month: 'long' }) => new Date(d).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'fr-FR', o);
const unsaved = () => S.sessions.length - (S.out.d ? Math.min(S.out.n, S.sessions.length) : 0);
const outside = () => S.out.d ? t(`Dernier fichier sauvegardé le ${shortDay(+day(S.out.d))}.`, `Last file saved on ${shortDay(+day(S.out.d))}.`) : t('Aucun fichier sauvegardé pour l’instant.', 'No file saved yet.');

Object.assign(SCREENS, Start.screens, CardioUI.screens);

/* ---------- Séance ---------- */
const curItem = () => S.active.items[S.active.cur];
function dial() {
  const a = S.active, i = curItem(), key = a.cur + ':' + i.ex + ':' + i.log.length;
  if (!ui.dial || ui.dial.key !== key) { const p = i.log[i.log.length - 1]; ui.dial = Object.assign({ key }, p ? nextSet(i, p) : suggest(i)); }
  return ui.dial;
}
const stepOf = e => e.eq.some(q => q === 'bar' || q === 'cable' || q === 'machine') ? 2.5 : 1;
/* réserve : combien il en restait après la dernière série, en un appui */
const effort = i => { const s = i.log[i.log.length - 1], hold = EXO[i.ex].u === 's'; return `<div class="effort"><p>${hold ? t('Encore combien de temps aurais-tu tenu ?', 'How much longer could you have held?') : t('Combien de reps te restait-il ?', 'How many reps did you have left?')}</p><div class="opts even">${[0, 1, 2, 3, 4].map(v => opt('effort', v, hold ? `${v * 5}${v === 4 ? '+' : ''} s` : v === 4 ? '4+' : v, s.f === v)).join('')}</div></div>`; };
const keepIn = i => i.easy ? t('3 ou 4', '3 or 4') : S.prof.lvl > 1 ? t('1 ou 2', '1 or 2') : t('2 ou 3', '2 or 3');
SCREENS.run = () => {
  const c = curItem().ex; over.innerHTML = body && !resting() && Moves.MOVES[c] ? `<p class="phase" data-id="${c}">${tr(Moves.MOVES[c].w[0])}</p>` : '';
  const a = S.active, i = curItem(), e = EXO[i.ex], n = i.log.length, full = n >= i.sets, last = a.cur === a.items.length - 1, prev = lastSets(i.ex), d = dial();
  const segs = `<div class="segs" aria-hidden="true">${a.items.map((x, k) => `<span class="${k === a.cur ? 'cur' : ''}">${Array.from({ length: Math.max(x.sets, x.log.length) }, (_, j) => `<i class="${j < x.log.length ? 'on' : ''}"></i>`).join('')}</span>`).join('')}</div>`;
  const pr = bestOf(i.ex), head = `<div class="run"><div class="row between">${btn('quit', t('Quitter', 'Leave'), 'txt')}<span class="dim">${i.aux === 'warm' ? t('Échauffement', 'Warm-up') : i.aux === 'cool' ? t('Retour au calme', 'Cool-down') : t('Exercice', 'Exercise')} ${a.cur + 1}/${a.items.length}</span></div>${segs}`;
  const log = n ? `<div class="logged">${i.log.map((s, k) => `<button type="button" class="${pr && power(e, s) > pr.p ? 'pr' : ''}" data-act="undo" data-v="${k}" aria-label="${t('Retirer la série', 'Remove set')} ${k + 1}">${setText(i.ex, s)}</button>`).join('')}</div>` : '';
  if (a.timer || a.due) {
    const rest = resting(), over = !rest && a.timer.over, nx = full ? a.items[a.cur + 1] : i;
    return head + `<div class="clock"><h2>${rest ? t('Repos', 'Rest') : tr(e.n)}</h2>${!rest && !over && e.side ? `<p class="side" id="side">${t('Premier côté', 'First side')}</p>` : ''}<span class="num" id="clock" role="timer">${a.due ? mmss(i.rest) : ''}</span>${'<span class="bar"><i id="clockbar"></i></span>'}<p class="dim">${over ? t('Temps atteint. Finis à ton rythme, puis valide.', 'Time reached. Finish at your own pace, then confirm.') : rest && nx ? (full ? t('Ensuite : ', 'Next: ') + tr(EXO[nx.ex].n) : t(`Ensuite : série ${n + 1} sur ${i.sets}`, `Next: set ${n + 1} of ${i.sets}`)) : tr(e.cue)}</p></div>${rest && n && !e.k ? effort(i) : ''}${a.due ? btn('rest-go', t('Lancer le repos', 'Start the rest'), 'go') + `<div class="row" style="margin-top:4px">${btn('rest-no', t('Continuer sans repos', 'Continue without rest'), 'txt')}</div>` : over ? btn('skip', t('Série terminée', 'Set done'), 'go') + `<div class="row" style="margin-top:4px">${btn('more', t('Ajouter 15 s', 'Add 15 s'), 'txt')}</div>` : `<div class="row">${btn('more', '+15 s')}${btn('skip', rest ? t('Passer', 'Skip') : t('Terminer la série', 'End set'))}</div>`}${log}</div>`;
  }
  const num = (k, label, step) => `<div class="dial"><button type="button" data-act="dial" data-v="${k}:-${step}" aria-label="${t('Moins', 'Less')}">−</button><label>${label}<input type="number" inputmode="decimal" min="0" step="any" data-dial="${k}" value="${d[k]}"></label><button type="button" data-act="dial" data-v="${k}:${step}" aria-label="${t('Plus', 'More')}">+</button></div>`;
  const s0 = suggest(i), hint = [full ? '' : d.why || s0.why, n ? '' : warmup(i, s0.w), prev ? t('La dernière fois : ', 'Last time: ') + prev.map(s => setText(i.ex, s)).join(', ') + '.' : ''].filter(Boolean).join(' ');
  const goal = `<p class="target"><span class="dim">${t('Objectif', 'Goal')}</span> <b>${i.sets} × ${s0.r}${e.u === 's' ? ' s' : isLoaded(e) && s0.w ? t(' à ', ' at ') + kg(s0.w) + '\u00a0kg' : ' reps'}</b>${e.side ? `<span class="dim">, ${t(`${s0.r / 2} s par côté`, `${s0.r / 2} s a side`)}</span>` : ''}${e.u === 's' || e.k ? '' : `<span class="dim">, ${t('garde', 'keep')} ${keepIn(i)} ${isLoaded(e) ? 'reps' : t('de côté', 'in reserve')}</span>`}</p>`;
  const main = full ? (last ? btn('finish', t('Terminer la séance', 'Finish the session'), 'go') : btn('fwd', t('Exercice suivant', 'Next exercise'), 'go'))
    : e.u === 's' ? btn('work', t(`Lancer la série ${n + 1} sur ${i.sets}`, `Start set ${n + 1} of ${i.sets}`), 'go') : btn('log', t(`Série ${n + 1} sur ${i.sets} faite`, `Set ${n + 1} of ${i.sets} done`), 'go');
  return head + `<div class="row between"><h1>${tr(e.n)}</h1>${btn('demo', t('Technique', 'Technique'), 'txt', `data-v="${i.ex}"`)}</div><p class="dim">${tr(e.cue)}</p>${goal}${log}${full ? e.k ? '' : effort(i) : `<div class="dials">${isLoaded(e) ? num('w', 'kg', stepOf(e)) : ''}${num('r', e.u === 's' ? t('secondes', 'seconds') : 'reps', e.u === 's' ? 5 : 1)}</div>`}${main}<p class="dim small" style="margin-top:12px">${hint}</p>
    <div class="row between" style="margin-top:4px">${full ? btn('extra', t('Une série de plus', 'One more set'), 'txt') : n || i.aux ? btn('skip-ex', t('Passer à la suite', 'Move on'), 'txt') : btn('swap', t('Changer d’exercice', 'Swap exercise'), 'txt')}${a.cur ? btn('prev', t('Précédent', 'Previous'), 'txt') : !last && !full && !n && !i.aux ? btn('skip-ex', t('Suivant', 'Next'), 'txt') : ''}</div></div>`;
};
function setTimer(k, secs) { S.active.timer = { k, end: +clock() + secs * 1000, total: secs }; save(); render(); aim(); tick(); }
function tick() {
  const tm = S.active && S.active.timer; if (!tm || ui.screen !== 'run') return;
  const left = (tm.end - clock()) / 1000; if (left <= 0 && !tm.over) return timeUp(left > -5);
  const c = $('#clock'); if (!c) return;
  if (tm.over) { const x = '+' + mmss(-left); if (c.textContent !== x) c.textContent = x; $('#clockbar').style.setProperty('--v', 1); return; }
  const txt = mmss(left); if (c.textContent !== txt) { c.textContent = txt; if (left <= 3.2) beep([440]); }
  const sd = $('#side'); if (sd && tm.k === 'work' && left <= tm.total / 2 && !sd.dataset.on) { sd.dataset.on = 1; sd.textContent = t('Change de côté', 'Switch sides'); if (left > tm.total / 2 - 2) { beep([523, 523]); buzz([60, 60, 60]); } }
  $('#clockbar').style.setProperty('--v', (tm.k === 'rest' ? left / tm.total : 1 - left / tm.total).toFixed(4));
}
function timeUp(loud) {
  const tm = S.active.timer, k = tm.k;
  if (loud) { beep([660, 880]); buzz([120, 60, 120]); if (document.hidden) notify(k === 'rest' ? t('Repos terminé', 'Rest is over') : t('Temps atteint', 'Time reached'), tr(EXO[curItem().ex].n), 'repos'); }
  /* fin du chrono : la série reste ouverte, c'est la personne qui la valide */
  if (k === 'work') { tm.over = 1; save(); render(); return tick(); }
  S.active.timer = null; afterRest();
}
function afterRest() {
  const i = curItem(); if (i.log.length >= i.sets && S.active.cur < S.active.items.length - 1) S.active.cur++;
  save(); render(); aim();
}
function logSet() {
  const a = S.active, i = curItem(), d = dial(), e = EXO[i.ex], s = { w: isLoaded(e) ? Math.max(0, +d.w || 0) : 0, r: Math.max(1, Math.round(+d.r || 0)) }, pr = bestOf(i.ex);
  const before = Math.max(0, ...i.log.map(x => power(e, x))); i.log.push(s); buzz(30);
  if (pr && power(e, s) > Math.max(pr.p, before) + 1e-6) { toast(t(`Record : ${setText(i.ex, s)}`, `Record: ${setText(i.ex, s)}`)); beep([523, 659, 784]); }
  if (body) body.scan();
  /* le repos attend un appui ; après un étirement, on passe directement au suivant */
  if (i.log.length >= i.sets && a.cur === a.items.length - 1) { save(); render(); aim(); } else if (e.k === 'flex') afterRest(); else { a.due = 1; save(); render(); aim(); }
  if (!e.k) Tour.start('rest');
}
SCREENS.end = () => {
  const o = ui.end, l = levelOf(XP.value);
  return `<div class="end"><p class="dim">${t(`Séance terminée, ${mins(o.dur)}`, `Session complete, ${mins(o.dur)}`)}</p><h1>${o.cardio && !(o.streakUp && S.streak.n > 1) ? t('Beau souffle', 'Good engine') : o.calm ? t('Bien étiré', 'Nicely stretched') : o.streakUp && S.streak.n > 1 ? t(`${S.streak.n} séances d’affilée`, `${S.streak.n} sessions in a row`) : t('Bien chauffé', 'Nicely heated')}</h1>
    <p style="margin-top:14px"><span class="num xp" id="xp">+${nb(o.xp)}</span> XP</p><div class="row between lv"><b id="lv" aria-live="polite">${t('Niveau', 'Level')} ${l}</b><span class="dim" id="rk">${tr(rankOf(l))}</span></div>${xpBar('big')}
    ${CardioUI.summary(o)}<ul class="sum">${o.lines.map(x => `<li><span>${esc(x[0])}</span><span>+${nb(x[1])}</span></li>`).join('')}</ul>
    ${o.prs.map(p => `<p class="win"><b>${t('Record', 'Record')}</b><br>${tr(EXO[p.id].n)}, ${setText(p.id, p.set)}</p>`).join('')}${o.goals.map(g => `<p class="win"><b>${t('Objectif de 8 semaines atteint', '8-week goal reached')}</b><br>${tr(EXO[g.id].n)}, ${setText(g.id, g)}</p>`).join('')}${o.shield ? `<p class="win"><b>${t('Bouclier gagné', 'Shield earned')}</b><br>${t('Il protège ta série une fois si tu manques un jour.', 'It protects your streak once if you miss a day.')}</p>` : ''}${o.badges.map(b => `<p class="win"><b>${tr(BADGES[b][0])}</b><br>${tr(BADGES[b][1])}</p>`).join('')}
    ${o.next.length ? `<h2 style="margin-top:28px">${t('La prochaine fois', 'Next time')}</h2><ul class="sum">${o.next.map(x => `<li><span>${tr(EXO[x.id].n)}</span><span>${setText(x.id, x.s)}</span></li>`).join('')}</ul>` : ''}${(r => r.state === 'go' ? '' : `<p class="win"><b>${tr(STATE[r.state])}</b><br>${r.why[0].txt} ${r.why[0].fix}</p>`)(recovery())}
    ${o.evo && o.evo.length ? `<h2 style="margin-top:28px">${t('Ton programme a évolué', 'Your programme has evolved')}</h2>${o.evo.map(e => `<p class="win"><b>${tr(e.n)}</b><br>${tr(e.why)}</p>`).join('')}${btn('evo-undo', t('Annuler', 'Undo'), 'txt')}` : ''}
    ${unsaved() >= 12 ? `<div class="win"><b>${t('Mets ta progression à l’abri', 'Keep your progress safe')}</b><p style="margin-bottom:12px">${t(`${unsaved()} séances n’existent que sur ce téléphone. Enregistre le fichier dans iCloud ou Drive.`, `${unsaved()} sessions exist only on this phone. Save the file to iCloud or Drive.`)}</p>${btn('export', t('Sauvegarder', 'Back up'), 'alt wide')}</div>` : ''}
    ${o.ms && o.ms.length ? `<div class="win">${btn('cooldown', t(`Enchaîner sur des étirements, ${estimate(coolFor(o.ms))} min`, `Follow with stretches, ${estimate(coolFor(o.ms))} min`), 'alt wide')}</div>` : ''}
    <p class="dim" style="margin:20px 0">${deadline()[0]}.</p>${btn('tab', t('Retour au corps', 'Back to the body'), 'go', 'data-v="body"')}</div>`;
};
/* la barre se remplit, et le personnage change sous les yeux quand un niveau est franchi */
function countUp() {
  const o = ui.end, here = () => ui.screen === 'end' && ui.end === o;
  XP.play(o.from, o.to, {
    step(k) { if (!here()) return; $('#xp').textContent = '+' + nb(o.xp * k); evolve(); },
    level(l, was) {
      if (!here()) return; const e = $('#lv'); e.textContent = `${t('Niveau', 'Level')} ${l}`; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); $('#rk').textContent = tr(rankOf(l));
      if (body) { body.burst(); body.gesture('win'); } beep([523, 784, 1046, 1318]); buzz([40, 30, 120]);
      const up = rankAt(l) > rankAt(was); over.innerHTML = `<p class="rise ${up ? 'rank' : ''} t${rankAt(l)}"><span>${up ? t('Nouvelle évolution', 'New evolution') : t('Niveau', 'Level')}</span><b>${up ? tr(rankOf(l)) : l}</b></p>`;
    }
  });
}

/* ---------- Panneaux ---------- */
/* il n'y a qu'un personnage : la démonstration l'emprunte, puis le rend à sa place */
function home() { if (!ui.demo) return; ui.demo = null; if (body) $('#stage').prepend($('#body')); paintBody(); aim(); }
function demo(id, back) {
  const e = EXO[id], m = Moves.MOVES[id], tip = fitTip(id), kgs = liftedBy(id), row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
  openSheet(tr(e.n), `${body ? `<div id="demo"><p class="phase" data-id="${id}">${tr(m.w[0])}</p></div>` : ''}<p>${tr(e.cue)}</p><dl class="tips">${row(t('À éviter', 'Avoid'), tr(m.no))}${m.hold || m.loop ? '' : row(t('Rythme', 'Tempo'), e.k === 'flex' ? t('Lent, au rythme de ta respiration.', 'Slow, in time with your breathing.') : m.fast ? t('Explosif à la montée, contrôlé au retour.', 'Explosive up, controlled on the way back.') : t('1 seconde sur l’effort en soufflant, 2 secondes sur le retour.', '1 second on the effort, breathing out, 2 seconds on the return.'))}${tip ? row(t('Réglage', 'Set-up'), tip) : ''}${kgs ? row(t('Charge réelle', 'Real load'), t(`Environ ${kgs} kg de ton poids.`, `About ${kgs} kg of your bodyweight.`)) : ''}${row('Muscles', names(e.p) + (e.s.length ? t(', avec l’aide de : ', ', helped by: ') + names(e.s).toLowerCase() : ''))}</dl>`, back ? btn('demo-back', t('Retour à la liste', 'Back to the list'), 'alt wide') : '');
  ui.demo = { id, back }; if (!body) return; $('#demo').prepend($('#body')); body.active(true); body.select(new Set()); body.heat(lit(id)); body.perform(id);
}
function openSheet(title, html, foot = '') {
  home(); ui.again = null; Tour.close();
  sheet.innerHTML = `<header><h2 id="sheet-title">${title}</h2>${btn('close', t('Fermer', 'Close'), 'txt')}</header><div>${html}</div>${foot ? `<footer>${foot}</footer>` : ''}`; if (!sheet.open) { sheet.showModal(); sheet.focus(); } sheet.scrollTop = 0;
}
const closeSheet = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
function buildSheet() {
  const d = ui.draft, sore = d.missing.filter(m => !LIFTS.some(e => usable(e) && e.p.includes(m) && !hurts(e.id))), late = d.missing.filter(m => !sore.includes(m)), note = (a, l) => l.length ? `<p class="dim" style="margin-top:10px">${a + names(l)}.</p>` : '';
  const miss = note(Object.keys(S.pain).length ? t('Laissés au repos à cause de ta douleur : ', 'Rested because of your pain: ') : t('Aucun exercice avec ton matériel pour : ', 'No exercise with your equipment for: '), sore) + note(t('Pas assez de temps pour : ', 'Not enough time for: '), late);
  openSheet(esc(tr(d.n)), `<p class="dim small" style="margin-bottom:8px">${t('Durée, en minutes', 'Length, in minutes')}</p><div class="opts even">${[20, 30, 45, 60, 75].map(m => opt('draft-min', m, m, d.min === m)).join('')}</div>
    <p class="dim small" style="margin:14px 0 4px">${t('Matériel : ', 'Equipment: ')}${S.prof.eq.length ? S.prof.eq.map(k => tr(EQUIP[k])).join(', ') : t('poids du corps', 'bodyweight')}</p>${exoList(d.items, 'draft-swap', 'draft')}${miss}${btn('draft-again', t('Proposer autre chose', 'Suggest something else'), 'txt')}`,
    btn('draft-go', t(`Préparer, ${estimate(d.items)} min`, `Get ready, ${estimate(d.items)} min`), 'go', d.items.length ? '' : 'disabled'));
}
/* avant chaque séance : forme, douleurs, puis l'objectif chiffré de chaque exercice */
function briefSheet() {
  const b = ui.brief; if (b.idx !== null && !b.own) b.items = S.plan.days[b.idx].items; const r = recovery(), soft = eased() || r.state !== 'go', f = S.feel && S.feel.d === iso() ? S.feel.v : '', { items, gone } = adapt(b.items, soft), all = wrap(items), off = items.length ? '' : 'disabled', rest = r.state === 'rest' && canRest();
  openSheet(esc(tr(b.n)), `${worked().length < 3 ? `<p class="dim" style="margin-bottom:16px">${t('Dis comment tu vas, l’appli ajuste la séance. Puis touche un exercice pour voir le geste.', 'Say how you are, the app adjusts the session. Then tap an exercise to see the move.')} ${btn('guide', t('C’est quoi 3 × 10 ?', 'What is 3 × 10?'), 'txt')}</p>` : ''}<h3>${t('Comment tu te sens ?', 'How do you feel?')}</h3><div class="opts even" style="margin:10px 0 20px">${Object.keys(FEEL).map(k => opt('feel', k, tr(FEEL[k]), f === k)).join('')}</div>
    <h3>${t('Une douleur aujourd’hui ?', 'Any pain today?')}</h3><div style="margin:10px 0 20px">${painPick()}</div>
    ${r.state === 'go' ? '' : `<h3 style="margin-bottom:8px">${meter(r)} ${tr(STATE[r.state])}</h3>${whyList(r)}`}
    <div class="row between gear"><h3>${t('Matériel : ', 'Equipment: ')}${tr(PLACES[S.prof.place]).toLowerCase()}</h3>${btn('gear', t('Changer', 'Change'), 'txt')}</div>
    ${items.length ? `<h3>${t('Guidé par l’appli', 'Guided by the app')}</h3><div style="margin:10px 0 20px">${F.extra()}</div>` : ''}
    ${CardioUI.forLift(items)}<h3 class="gap">${t('Tes objectifs', 'Your goals')}</h3>${gone.length ? `<p class="dim small" style="margin-top:6px">${gone.some(hurts) ? t('Écarté à cause de la douleur : ', 'Left out because of pain: ') : t('Remplacé, matériel absent : ', 'Replaced, equipment missing: ')}${gone.map(id => tr(EXO[id].n)).join(', ')}.</p>` : ''}${items.length ? aimList(items, 'brief') : `<p class="dim" style="margin-top:8px">${t('Aucun exercice de cette séance ne ménage la zone. Fais travailler le reste du corps, ou repose-toi.', 'No exercise in this session spares the area. Train the rest of your body, or rest.')}</p>${btn('spare', t('Séance sur les autres muscles', 'Session on other muscles'), 'alt wide" style="margin-top:12px')}`}`,
    !soft ? btn('go-full', t(`Démarrer, ${estimate(all)} min`, `Start, ${estimate(all)} min`), 'go', off)
      : `<div class="stack">${rest ? btn('rest', t('Me reposer, série protégée', 'Rest, streak protected'), 'go') : btn('go-light', t(`Version allégée, ${estimate(all)} min`, `Light version, ${estimate(all)} min`), 'go', off)}<div class="row">${rest ? btn('go-light', t('Version allégée', 'Light version'), 'alt', off) : ''}${btn('go-full', t('Séance complète', 'Full session'), 'alt', off)}</div></div>`);
}
function brief(n, items, idx = null) { unpeek(); ui.brief = { n, items, idx }; briefSheet(); }
const keepSheet = fn => { const y = sheet.scrollTop; fn(); sheet.scrollTop = y; };
/* une réponse change : on rafraîchit là où la question a été posée */
const answered = () => { save(); if (sheet.open && ui.brief) keepSheet(briefSheet); else keepScroll(render); };
const FROM = { draft: () => buildSheet(), brief: () => briefSheet(), ...Start.from, swap: () => swapSheet(...ui.swapArgs) };
function makeDraft(seed) { const ms = ui.draft.ms; Object.assign(ui.draft, generate(ms, { min: ui.draft.min, seed: seed || Date.now() })); buildSheet(); }
function swapSheet(act, item, taken) { ui.swapArgs = [act, item, taken]; const l = swaps(item.ex, taken).sort((a, b) => hurts(a.id) - hurts(b.id)); openSheet(t('Remplacer par', 'Replace with'), l.length ? `<ul class="exos">${l.map(e => `<li>${exoName(e.id, hurts(e.id) ? t('Sollicite ta zone douloureuse', 'Loads your painful area') : names(e.p), 'swap')}${btn(act, t('Choisir', 'Choose'), 'txt', `data-v="${e.id}"`)}</li>`).join('')}</ul>` : `<p class="dim">${t('Aucun autre exercice avec ton matériel. Ajoute ce que tu as juste en dessous.', 'No other exercise with your equipment. Add what you have just below.')}</p>`, btn('gear', t('Changer mon matériel', 'Change my equipment'), 'alt wide')); }
const musclePick = (act, set) => `<div class="opts">${ALL.map(m => opt(act, m, tr(MUSCLE[m].n), set.has(m))).join('')}</div>`;
function planSheet() { openSheet(t('Mon programme', 'My programme'), `<p class="dim" style="margin-bottom:14px">${t(`${pl(S.prof.days.length, 'séance', 'séances')} par semaine, ${S.prof.min} min chacune. Décoche ce que tu ne veux pas travailler.`, `${pl(S.prof.days.length, 'session', 'sessions')} a week, ${S.prof.min} min each. Untick what you do not want to train.`)}</p>${musclePick('plan-m', ui.planSel)}`, btn('plan-go', t('Construire le programme', 'Build the programme'), 'go', ui.planSel.size ? '' : 'disabled')); }
const ask = (title, text, act, label, v = '') => openSheet(title, `<p>${text}</p>`, `<div class="row">${btn('close', t('Annuler', 'Cancel'))}${btn(act, label, 'alt', `data-v="${esc(v)}"`)}</div>`);

function saveFile(name, text, type) {
  const blob = new Blob([text], { type }), file = new File([blob], name, { type });
  if (coarse && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).then(() => true, () => false);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return Promise.resolve(true);
}

const keepScroll = fn => { const y = view.scrollTop; fn(); view.scrollTop = y; };

/* ---------- Actions ---------- */
/* matériel du moment : lieu, puis pièces ; tout s'adapte à la validation de chaque appui */
function gearSheet(back) {
  const from = back || (sheet.open && ui.brief ? briefSheet : null);
  openSheet(t('Mon matériel', 'My equipment'), `<p class="dim" style="margin-bottom:12px">${t('Choisis où tu es, puis ce qui est libre. Tes exercices s’adaptent, et reviennent quand le matériel revient.', 'Pick where you are, then what is free. Your exercises adapt, and come back when the equipment does.')}</p>${F.eq()}`, from ? btn('gear-ok', t('Valider', 'Done'), 'go') : btn('close', t('Valider', 'Done'), 'go'));
  ui.again = () => gearSheet(from); ui.gearBack = from;
}
/* rafraîchit l'écran et, s'il est ouvert, le panneau où la réponse a été donnée */
function refresh() { const again = sheet.open && ui.again; keepScroll(render); if (again) keepSheet(again); }
function geared(n) { if (S.active && ui.screen === 'run') { ui.dial = null; aim(); } refresh(); if (n) toast(t(`${pl(n, 'exercice adapté', 'exercices adaptés')}`, `${pl(n, 'exercise', 'exercises')} adapted`)); }
let peekT = 0;
const unpeek = () => { clearTimeout(peekT); if (ui.preview === null) return; ui.preview = null; XP.preview(null); };
const draftFor = ms => { ui.draft = { ms, n: sessionName(ms), min: S.prof.min }; makeDraft(); };
const ACT = {
  'stat-tab'(v) { ui.stat = v; go('stats'); },
  'plan-tab'(v) { ui.plan = v; go('plan'); }, week(v) { ui.week = +v || null; keepScroll(render); const b = $('.road [aria-pressed="true"]'); if (b) b.focus({ preventScroll: true }); },
  gear: () => gearSheet(), 'gear-ok'() { const b = ui.gearBack; if (b) b(); else closeSheet(); }, place(v) { if (v !== S.prof.place) geared(setEq(eqOf(v), v)); },
  auto(v) { S.prof.auto = !!v; save(); keepScroll(render); },
  quests() { const q = weekContracts(); openSheet(t('Quêtes de la semaine', 'Weekly quests'), `<p class="dim" style="margin-bottom:14px">${t('De nouvelles quêtes arrivent chaque lundi. Elles sont calées sur tes jours et ta durée, pour ne jamais pousser au surmenage.', 'New quests arrive every Monday. They are set from your days and length, so they never push you to overtrain.')}</p>${q.map(dealOf).join('')}`, btn('close', t('Fermer', 'Close'), 'alt wide')); },
  'evo-go'(v) { const e = pending().find(x => x.id === v); if (!e) return render(); applyEvos([e]); refit(); save(); render(); view.scrollTop = 0; toast(t('Programme mis à jour', 'Programme updated')); },
  'evo-no'(v) { S.skip[v] = addDays(iso(), 14); save(); keepScroll(render); },
  'evo-undo'() { undoEvolve(); if (ui.end) ui.end.evo = []; keepScroll(render); toast(t('Évolution annulée', 'Change undone')); },
  'tour-next': () => Tour.next(), 'tour-skip': () => Tour.close(), 'tour-again'() { closeSheet(); S.seen = {}; save(); go('body'); Tour.start('home'); },
  range(v) { ui.range = +v; keepScroll(render); }, metric(v) { ui.metric = v; keepScroll(render); },
  ranks() { const now = rankAt(levelOf(S.xp)); openSheet(t('Évolutions', 'Evolutions'), `<p class="dim" style="margin-bottom:8px">${t('Ton personnage et ta barre changent tous les 5 niveaux, un peu plus à chaque niveau.', 'Your character and bar change every 5 levels, a little more with each one.')}</p><ul class="exos">${RANKS.map((r, i) => `<li><b>${tr(r)}</b>${btn('peek', t('Aperçu', 'Preview'), 'txt', `data-v="${i}" aria-label="${t('Aperçu', 'Preview')} ${tr(r)}"`)}<span class="dim">${i === now ? t('Ton rang actuel. ', 'Your current rank. ') : `${t('Niveau', 'Level')} ${i * 5 + 1}. `}${tr(RANK_FX[i])}</span></li>`).join('')}</ul>`); },
  peek(v) { closeSheet(); ui.sel.clear(); ui.last = null; ui.preview = +v; XP.preview(+v); go('body'); if (body) body.burst(); clearTimeout(peekT); peekT = setTimeout(() => { unpeek(); if (ui.screen === 'body') render(); }, 8000); },
  weak(v) { const w = weakSpots().find(x => x.m === v); if (!w) return; if (body) body.look(v); openSheet(tr(MUSCLE[v].n), `<p>${w.why}</p><p class="dim" style="margin-top:8px">${w.fix}</p>`, `<div class="stack">${btn('weak-go', t('Créer une séance pour ce muscle', 'Build a session for this muscle'), 'go', `data-v="${v}"`)}${btn('boost', t('Cibler tous mes points faibles', 'Target all my weak spots'), 'alt wide')}</div>`); },
  'weak-go': v => draftFor([v]), boost: () => draftFor(weakSpots().map(w => w.m)),
  close: closeSheet,
  demo(v, e) { demo(v, FROM[e.dataset.from]); }, 'demo-back'() { const b = ui.demo && ui.demo.back; if (b) b(); else closeSheet(); },
  feel(v) { S.feel = S.feel && S.feel.d === iso() && S.feel.v === v ? null : { d: iso(), v }; answered(); },
  pain(v) { if (S.pain[v]) delete S.pain[v]; else S.pain[v] = iso(); answered(); },
  light() { S.light = eased() ? null : addDays(iso(), 6); save(); keepScroll(render); toast(S.light ? t('Semaine légère lancée', 'Light week started') : t('Semaine légère arrêtée', 'Light week ended')); },
  rest() { S.rests[iso()] = 1; save(); closeSheet(); go('body'); toast(t('Repos enregistré, ta série tient', 'Rest logged, your streak holds')); },
  'go-full'() { begin(ui.brief.n, wrap(adapt(ui.brief.items, false).items), ui.brief.idx); }, 'go-light'() { begin(ui.brief.n, wrap(adapt(ui.brief.items, true).items), ui.brief.idx); },
  /* muscles hors de la zone douloureuse, les plus reposés d'abord */
  spare() { const h = heatMap(), idx = ui.brief.idx; let ms = ALL.filter(m => !Object.keys(S.pain).some(z => ZONES[z].m.includes(m)) && LIFTS.some(e => usable(e) && e.p.includes(m) && !hurts(e.id))).sort((a, b) => (h[a] || 0) - (h[b] || 0)).slice(0, 6); if (!ms.length) return toast(t('Aucun exercice possible avec ton matériel, repose-toi', 'No exercise possible with your equipment, take a rest')); ms = ALL.filter(m => ms.includes(m)); const g = generate(ms), n = sessionName(ms); ui.brief = { n, items: g.items, idx, own: 1 }; briefSheet(); },
  size() { closeSheet(); go('prefs'); const i = $('[data-set="kg"]'); i.scrollIntoView({ block: 'center' }); i.focus(); },
  'goal-drop'(v) { S.goals = S.goals.filter(g => g.id !== v); S.noGoal[v] = 1; refreshGoals(); save(); keepScroll(render); },
  'goal-add'() { const l = [...new Set(inOrder().reverse().flatMap(s => s.ex.map(x => x.id)))].filter(id => !EXO[id].k && !S.goals.some(g => g.id === id)).map(makeGoal).filter(Boolean); openSheet(t('Ajouter un objectif', 'Add a goal'), l.length ? `<ul class="exos">${l.map(g => `<li><b>${tr(EXO[g.id].n)}</b>${btn('goal-set', t('Choisir', 'Choose'), 'txt', `data-v="${g.id}"`)}<span class="dim">${setText(g.id, g)} ${t('dans 8 semaines', 'in 8 weeks')}</span></li>`).join('')}</ul>` : `<p class="dim">${t('Tous tes exercices ont déjà un objectif.', 'All your exercises already have a goal.')}</p>`); },
  'goal-set'(v) { const g = makeGoal(v); if (g) { S.goals.push(g); delete S.noGoal[v]; save(); } closeSheet(); keepScroll(render); },
  effort(v) { const i = curItem(), s = i.log[i.log.length - 1]; if (!s) return; Tour.close(); if (s.f === +v) delete s.f; else s.f = +v; ui.dial = null; save(); render(); tick(); },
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
  'draft-go'() { brief(ui.draft.n, ui.draft.items); },
  next() { const p = S.plan; brief(p.days[p.idx].n, p.days[p.idx].items, p.idx); },
  resume() { go('run'); awake(true); wakeAudio(); },
  'plan-sheet'() { ui.planSel = new Set(S.plan ? S.plan.muscles : ui.sel.size ? ui.sel : ALL); planSheet(); },
  'plan-m'(v, e) { ui.planSel.has(v) ? ui.planSel.delete(v) : ui.planSel.add(v); e.setAttribute('aria-pressed', ui.planSel.has(v)); $('[data-act="plan-go"]').disabled = !ui.planSel.size; },
  'plan-go'() { buildPlan([...ui.planSel]); closeSheet(); go('plan'); },
  replan() { buildPlan(S.plan.muscles, { avoid: new Set(S.plan.days.flatMap(d => d.items.map(i => i.ex))) }); render(); toast(t('Nouveaux exercices', 'New exercises')); },
  'plan-pick'(v) { S.plan.idx = +v; save(); go('plan'); },
  'plan-swap'(v) { ui.swapAt = +v; const it = S.plan.days[S.plan.idx].items; swapSheet('plan-set', it[+v], it.map(i => i.ex)); },
  'plan-set'(v) { const it = S.plan.days[S.plan.idx].items; it[ui.swapAt] = prescribe(EXO[v], it[ui.swapAt].sets); save(); closeSheet(); render(); },

  eq(v) { const e = S.prof.eq; geared(setEq(!v ? [] : e.includes(v) ? e.filter(x => x !== v) : [...e, v])); },
  lvl(v) { S.prof.lvl = +v; save(); keepScroll(render); }, min(v) { S.prof.min = +v; save(); keepScroll(render); },
  /* nouvel objectif : mêmes exercices, autre fourchette, et un bloc qui repart */
  goal(v) { if (S.prof.goal !== v) { S.prof.goal = v; if (S.plan) { S.plan.hist = []; S.plan.block = 0; S.plan.at = iso(); S.plan.days.forEach(d => { d.items = d.items.map(i => Object.assign(prescribe(EXO[i.ex], i.sets), i.o ? { o: i.o } : {})); }); toast(t('Reps et repos adaptés dans ton programme', 'Reps and rest adapted in your programme')); } } save(); keepScroll(render); },
  day(v) { const d = S.prof.days, n = +v; if (d.includes(n) && d.length === 1) return toast(t('Garde au moins un jour', 'Keep at least one day')); checkStreak(); S.prof.days = d.includes(n) ? d.filter(x => x !== n) : [...d, n]; if (S.plan) S.plan.daysAt = iso(); save(); keepScroll(render); },
  sound() { S.prof.sound = !S.prof.sound; save(); keepScroll(render); wakeAudio(); beep([660, 880]); },
  lang(v) { if (v === LANG) return; localStorage.setItem('lang', v); const u = new URL(location.href); u.searchParams.delete('lang'); u.hash = ''; history.replaceState(null, '', u.href); location.reload(); },
  pause() { checkStreak(); S.paused = !S.paused; S.streak.eval = addDays(iso(), -1); save(); keepScroll(render); toast(S.paused ? t('Série figée', 'Streak frozen') : t('C’est reparti', 'Back on')); },
  async notif() { const r = await Notification.requestPermission(); keepScroll(render); if (r === 'granted') notify(t('Notifications actives', 'Notifications on'), t('On se retrouve au prochain rendez-vous.', 'See you at the next appointment.'), 'test'); },
  ics: () => saveFile(t('rappels-seances.ics', 'session-reminders.ics'), icsText(), 'text/calendar'),
  gcal: () => window.open(googleLink(), '_blank', 'noopener'),
  async export() { const n = S.sessions.length, ok = await saveFile(`surchauffe-${iso()}.json`, JSON.stringify(Object.assign({}, S, { app: 'surchauffe', appv: S.app })), 'application/json'); if (!ok) return; S.out = { d: iso(), n }; save(); if (ui.screen === 'prefs' || ui.screen === 'end') { keepScroll(render); toast(t('Fichier sauvegardé', 'File saved')); } },
  async copies() {
    const l = await Vault.list(), why = { day: '', update: t(', avant mise à jour', ', before an update'), restore: t(', avant restauration', ', before a restore') };
    openSheet(t('Copies automatiques', 'Automatic copies'), `<p class="dim" style="margin-bottom:10px">${t('Une par jour d’utilisation, et une avant chaque mise à jour. Elles restent sur ce téléphone.', 'One per day of use, and one before each update. They stay on this phone.')}</p>${l.length ? `<ul class="exos">${l.map(c => `<li><b>${shortDay(c.at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</b>${btn('copy-ask', t('Revenir ici', 'Go back to this'), 'txt', `data-v="${esc(c.k)}"`)}<span class="dim">${pl(c.n, t('séance', 'session'), t('séances', 'sessions'))}, ${t('niveau', 'level')} ${levelOf(c.xp)}${why[c.kind] || ''}</span></li>`).join('')}</ul>` : `<p>${t('Aucune copie pour l’instant.', 'No copy yet.')}</p>`}`);
  },
  async 'copy-ask'(v) { const c = (await Vault.list()).find(x => x.k === v); if (c) ask(t('Revenir à cette copie ?', 'Go back to this copy?'), t(`Elle contient ${pl(c.n, 'séance', 'séances')}, tu en as ${S.sessions.length} aujourd’hui. Ta progression actuelle est copiée avant, tu pourras y revenir.`, `It holds ${pl(c.n, 'session', 'sessions')}, you have ${S.sessions.length} today. Your current progress is copied first, so you can come back to it.`), 'copy-go', t('Revenir', 'Go back'), v); },
  async 'copy-go'(v) { const c = (await Vault.list()).find(x => x.k === v); if (!c) return; try { await takeIn(JSON.parse(c.data)); } catch (e) { console.error(e); toast(t('Cette copie est illisible', 'This copy cannot be read')); } },
  import: () => $('#file').click(),
  wipe: () => ask(t('Tout effacer ?', 'Erase everything?'), t(`Tes ${S.sessions.length} séances, ta série et ton niveau seront perdus. C’est définitif.`, `Your ${S.sessions.length} sessions, streak and level will be lost. This cannot be undone.`), 'wipe-go', t('Effacer', 'Erase')),
  'wipe-go'() { Vault.clear(); localStorage.removeItem(KEY + '.illisible'); S = blank(); S.app = APP; save(); closeSheet(); ui.sel.clear(); ui.step = 0; go('hello'); },
  'del-session': v => ask(t('Supprimer la séance ?', 'Delete the session?'), t('Les records et niveaux des muscles seront recalculés. L’XP et la série ne changent pas.', 'Records and muscle levels are recalculated. XP and streak do not change.'), 'del-go', t('Supprimer', 'Delete'), v),
  'del-go'(v) { S.sessions.splice(+v, 1); S.goals = S.goals.filter(g => historyOf(g.id).length); save(); closeSheet(); keepScroll(render); },
  streak() { const s = S.streak; openSheet(s.n ? t(`Série de ${s.n}`, `Streak of ${s.n}`) : t('Ta série', 'Your streak'), `<div class="stack"><p>${t('Elle monte d’un cran à chaque jour d’entraînement et tombe si tu manques un jour prévu. Venir la veille compte.', 'It goes up with each training day and ends if you miss a planned day. Coming the day before counts.')}</p><p>${t(`Plus elle est longue, plus tu gagnes d’XP : ×${kgx(combo(s.n))} en ce moment, jusqu’à ×2.`, `The longer it is, the more XP you earn: ×${kgx(combo(s.n))} right now, up to ×2.`)}</p><p>${t(`Toutes les 5 séances, tu gagnes un bouclier (3 au maximum) qui absorbe un jour manqué. Tu en as ${s.shields}, le prochain arrive dans ${pl(5 - s.fuel, 'séance', 'séances')}.`, `Every 5 sessions you earn a shield (3 at most) that absorbs a missed day. You have ${s.shields}, the next one comes in ${pl(5 - s.fuel, 'session', 'sessions')}.`)}</p><p class="dim">${t(`Ton record : ${s.best}.`, `Your best: ${s.best}.`)}</p></div>`); },

  dial(v) { const [k, n] = v.split(':'), d = dial(); d[k] = Math.max(0, Math.round((+d[k] + +n) * 100) / 100); const i = $(`[data-dial="${k}"]`); if (i) i.value = d[k]; },
  log() { wakeAudio(); logSet(); },
  work() { wakeAudio(); setTimer('work', Math.max(5, +dial().r || 30)); },
  'rest-go'() { wakeAudio(); S.active.due = 0; setTimer('rest', curItem().rest); }, 'rest-no'() { S.active.due = 0; afterRest(); },
  more() { const x = S.active.timer; if (!x) return; if (x.over) { x.over = 0; x.end = +clock(); } x.end += 15e3; x.total += 15; if (x.k === 'work') dial().r = x.total; save(); render(); tick(); },
  skip() { const x = S.active.timer; if (!x) return; S.active.timer = null; if (x.k === 'work') { dial().r = x.over ? x.total : Math.max(1, Math.round(x.total - (x.end - clock()) / 1000)); logSet(); } else afterRest(); },
  undo(v) { const i = curItem(), s = i.log[+v]; if (!s) return; i.log.splice(+v, 1); S.active.timer = null; S.active.due = 0; save(); ui.dial = null; render(); aim(); toast(t('Série retirée', 'Set removed')); },
  extra() { curItem().sets = curItem().log.length + 1; save(); render(); },
  fwd() { S.active.cur++; S.active.timer = null; S.active.due = 0; save(); render(); view.scrollTop = 0; aim(); }, 'skip-ex'() { const a = S.active; if (a.cur < a.items.length - 1) ACT.fwd(); else ACT.quit(); }, prev() { S.active.cur--; save(); render(); aim(); },
  swap() { swapSheet('swap-set', curItem(), S.active.items.map(i => i.ex)); },
  'swap-set'(v) { const a = S.active; a.items[a.cur] = Object.assign(prescribe(EXO[v], curItem().sets), { log: [] }); save(); closeSheet(); render(); aim(); },
  quit() { const n = doneSets(S.active); openSheet(t('Quitter la séance', 'Leave the session'), `<p class="dim">${n ? t(`${pl(n, 'série enregistrée', 'séries enregistrées')}.`, `${pl(n, 'set logged', 'sets logged')}.`) : t('Aucune série enregistrée.', 'No set logged.')}</p>`, `<div class="stack">${n ? btn('finish', t('Terminer maintenant', 'Finish now'), 'go') : ''}<div class="row">${btn('tab', t('Reprendre plus tard', 'Resume later'), 'alt', 'data-v="body"')}${btn('drop', t('Abandonner', 'Discard'))}</div></div>`); },
  drop() { S.active = null; save(); closeSheet(); awake(false); go('body'); },
  finish() { closeSheet(); if (!doneSets(S.active)) return; const load = loadOf(S.active.items.filter(i => i.log.length).map(i => ({ id: i.ex, sets: i.log }))); const its = S.active.items, real = its.filter(i => i.log.length && !isFlex(i.ex)); ui.end = finishSession(); ui.end.load = load; ui.end.calm = !real.length; ui.end.ms = its.some(i => isFlex(i.ex) && i.log.length && i.aux !== 'warm') ? [] : ofItems(real); XP.stop(ui.end.from); awake(false); ui.sel.clear(); ui.last = null; go('end'); countUp(); if (body) { body.scan(); body.whole(0.25); body.gesture('win'); } beep([523, 659]); buzz([60, 40, 60, 40, 200]); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
};
Object.assign(ACT, Start.acts, CardioUI.acts);
const kgx = n => n.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 2 });
function begin(n, items, idx = null) { if (S.cardio.live) return toast(t('Termine d’abord ta séance cardio en cours', 'Finish your current cardio session first')); closeSheet(); unpeek(); wakeAudio(); startSession(n, items, idx); ui.dial = null; go('run'); awake(true); if (body) body.scan(); Tour.start('run'); }

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.v, b); });
document.addEventListener('input', e => { const d = e.target.dataset; if (d.set === 'test') ui.tv = { k: S.testing.at, n: Math.max(0, Math.round(+e.target.value) || 0) }; if (d.dial) dial()[d.dial] = Math.max(0, parseFloat(e.target.value) || 0); });
sheet.addEventListener('close', () => { home(); ui.brief = null; ui.again = null; if (ui.screen === 'body' && body) body.whole(); });
/* poids et taille : on ne redessine que les conseils, pour ne pas perdre l'appui sur le bouton suivant */
document.addEventListener('change', e => {
  const k = e.target.dataset.set; if (k !== 'kg' && k !== 'cm') return; const [lo, hi] = k === 'kg' ? [30, 250] : [120, 230], v = parseFloat(String(e.target.value).replace(',', '.')) || 0;
  if (v && (v < lo || v > hi)) { e.target.value = S.prof[k] || ''; return toast(t(`Entre ${lo} et ${hi}`, `Between ${lo} and ${hi}`)); } const before = S.prof[k]; S.prof[k] = v; if (k === 'kg' && v && v !== before) { weighed(v, before); if (body) body.shape(S.prof.sex, bodyFat()); } save(); $('#tips').innerHTML = tips();
});
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if ((ui.screen === 'stats' && ui.stat === 'curves') || (ui.screen === 'cardio' && ui.ctab === 'form')) keepScroll(render); } });
document.addEventListener('change', e => { if (e.target.dataset.set === 'exo') { ui.exo = e.target.value; keepScroll(render); $('[data-set="exo"]').focus(); } });
document.addEventListener('change', e => { if (e.target.dataset.set === 'hour' && /^\d\d:\d\d$/.test(e.target.value)) { S.prof.hour = e.target.value; save(); } });
document.addEventListener('focusin', e => { if (e.target.dataset.dial) e.target.select(); });
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (d.app !== 'surchauffe') throw 0; d.app = d.appv || 0; delete d.appv; if (d.v > SAVE) return toast(t('Ce fichier vient d’une version plus récente. Ferme et rouvre l’appli, puis réessaie.', 'This file comes from a newer version. Close and reopen the app, then try again.')); await takeIn(d); S.out = { d: iso(), n: S.sessions.length }; save(); } catch (x) { toast(t('Ce fichier n’est pas une sauvegarde de l’appli', 'This file is not a backup from this app')); }
});
/* remplace la progression actuelle, après en avoir gardé une copie */
async function takeIn(d) {
  const next = adopt(migrate(d)); if (S.setup) await Vault.keep('restore', S); next.setup = true; next.cardio.live = null; next.app = APP; S = next; save(); checkStreak(); XP.set(S.xp); closeSheet(); go('stats');
  toast(t(`${pl(S.sessions.length, 'séance restaurée', 'séances restaurées')}`, `${pl(S.sessions.length, 'session', 'sessions')} restored`));
}

/* ---------- Mise à jour de l'appli ----------
   sw.js installe la nouvelle version en entier, puis la signale. On recharge à un moment calme : jamais pendant
   une séance, un bilan, une saisie ou un panneau ouvert. La progression est enregistrée avant. */
let reg = null, checked = 0;
function checkUpdate() { if (!reg) return; checked = Date.now(); reg.update().catch(() => {}); const c = navigator.serviceWorker.controller; if (c) c.postMessage('version'); }
function applyUpdate() {
  /* séance restée ouverte : on attend que l'appli passe en arrière-plan sans chrono en cours, la séance reprend où elle en était */
  const pausedRun = ui.screen === 'run' && document.hidden && S.active && !S.active.timer;
  if (!ui.next || CardioUI.running() || (['run', 'end', 'hello', 'test', 'live'].includes(ui.screen) && !pausedRun) || sheet.open || Tour.on() || (!document.hidden && ui.sel.size) || /^(INPUT|SELECT)$/.test(document.activeElement.tagName)) return;
  const k = 'surchauffe.maj'; try { if (sessionStorage.getItem(k) === String(ui.next)) return; sessionStorage.setItem(k, ui.next); } catch (e) { return; }      /* un seul essai par version, pas de boucle */
  save(); location.reload();
}
/* après une mise à jour : on l'annonce une fois, et on propose ce qui manque au profil */
function whatsNew() {
  if (!S.setup || S.active || S.cardio.live || S.notice || S.app >= APP) return; const l = Object.keys(NEWS).map(Number).filter(v => v > S.app && v <= APP).flatMap(v => NEWS[v]); S.app = APP; save();
  if (!l.length) return toast(t('Appli mise à jour', 'App updated'));
  openSheet(t('Appli mise à jour', 'App updated'), `<div class="stack">${l.map(x => `<p>${tr(x)}</p>`).join('')}${sized() ? '' : `<p>${t('Il manque ton poids et ta taille pour estimer tes charges.', 'Your weight and height are missing to estimate your loads.')}</p>`}</div>`, `<div class="stack">${sized() ? '' : btn('size', t('Ajouter poids et taille', 'Add weight and height'), 'alt wide')}${btn('close', t('Continuer', 'Continue'), 'go')}</div>`);
}
/* l'appli ouverte deux fois : on suit la dernière qui a enregistré */
addEventListener('storage', e => { if (e.key === KEY && e.newValue && !S.active && !S.cardio.live) { load(); XP.set(S.xp); if (!sheet.open && ui.screen !== 'end') render(); } });

document.addEventListener('visibilitychange', () => { if (document.hidden) { badge(); applyUpdate(); return; } checkUpdate(); if (CardioUI.running()) { awake(true); CardioUI.tick(); } else if (S.active && ui.screen === 'run') { awake(true); tick(); } else wake(); });
/* au retour dans l'appli : la date a pu changer */
let seen = iso();
function wake() { checkStreak(); if (S.notice) { const n = S.notice; S.notice = null; save(); news(n); } if (seen !== iso()) { seen = iso(); if (ui.screen !== 'run' && ui.screen !== 'live') render(); } else if (ui.screen === 'body') $('#hud').innerHTML = hud(); }
function news(n) {
  if (n.k === 'shield') openSheet(t('Ta série tient', 'Your streak holds'), `<p>${t(`Tu as manqué un rendez-vous, un bouclier a pris le coup. Série : ${S.streak.n}. Il t’en reste ${S.streak.shields}.`, `You missed an appointment and a shield took the hit. Streak: ${S.streak.n}. You have ${S.streak.shields} left.`)}</p>`, btn('close', t('Compris', 'Got it'), 'go'));
  else openSheet(t(`Série arrêtée à ${n.n}`, `Streak ended at ${n.n}`), `<p>${t(`Un jour prévu est passé sans séance. Ton record reste ${S.streak.best}, et ton niveau ne bouge pas. Une séance aujourd’hui relance la série.`, `A planned day went by without a session. Your best is still ${S.streak.best} and your level does not change. One session today restarts the streak.`)}</p>`, btn('close', t('On repart', 'Start again'), 'go'));
}
setInterval(tick, 200); setInterval(Start.tick, 200); setInterval(CardioUI.tick, 200); setInterval(() => { if (Date.now() - checked > 18e5) checkUpdate(); applyUpdate(); remind(); if (ui.screen === 'body' && !document.hidden) wake(); }, 30000);

/* ---------- Démarrage ---------- */
const found = load(); checkStreak(); XP.set(S.xp); if (S.setup && S.sessions.length && !S.goals.length) { refreshGoals(); save(); }
$('#body').setAttribute('aria-label', t('Corps humain en 3D. La liste des muscles est aussi disponible en bouton.', '3D human body. The muscle list is also available as a button.'));
CardioUI.boot(); ui.screen = !S.setup ? 'hello' : S.cardio.live ? 'live' : S.active ? 'run' : 'body'; render(); whatsNew();
/* sauvegarde principale absente ou illisible : on reprend la dernière copie */
if (!found) Vault.latest().then(c => { if (!c || S.setup) return; S = adopt(migrate(JSON.parse(c.data))); save(); checkStreak(); XP.set(S.xp); go(S.active ? 'run' : 'body'); toast(t('Progression retrouvée à partir d’une copie', 'Progress recovered from a copy')); }).catch(e => console.error(e));
requestAnimationFrame(() => setTimeout(() => {
  try { body = Body.create($('#body'), { still, sex: S.prof.sex, fat: bodyFat(), onFrame: placeTags, onPick(m) { if (ui.demo || ui.screen !== 'body') return; unpeek(); ui.sel.has(m) ? ui.sel.delete(m) : ui.sel.add(m); ui.last = ui.sel.has(m) ? m : null; buzz(12); const x = $('.tray .opts').scrollLeft; render(); $('.tray .opts').scrollLeft = x; Tour.picked(); } }); } catch (e) { console.error(e); }
  if (!body) { $('#stage').innerHTML = `<p class="dim" style="padding:20px">${t('La 3D n’est pas disponible ici. Utilise la liste des muscles.', '3D is not available here. Use the muscle list.')}</p><div id="over" hidden></div>`; return; }
  window.body3d = body; render(); evolve(true); aim(); body.scan(); if (S.notice) wake(); if (S.setup && ui.screen === 'body' && !S.testing) Tour.start('home');
}, 30));
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.app > APP) { ui.next = e.data.app; applyUpdate(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; checkUpdate(); }).catch(e => console.warn(e));
}
