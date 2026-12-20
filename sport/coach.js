/* Coach : gabarit, charges conseillées, progression, objectifs, récupération. Aucun affichage ici.
   Tous les chiffres sont des repères d'entraînement courants, pas un avis médical. */
'use strict';
const clamp01 = v => Math.max(0, Math.min(1, v));
const round = (v, s) => Math.max(s, Math.round(v / s) * s);

/* ---------- Gabarit ---------- */
/* charge maximale (1 rep) d'une personne entraînée de 75 kg, en multiple du poids du corps ; par main pour les haltères */
const RATIO = {
  barbench: 1.2, dbbench: 0.45, dbfloor: 0.42, dbincline: 0.39, dbfly: 0.21, cablefly: 0.2, chestmachine: 1.1, dbpress: 0.3, barpress: 0.78, lateral: 0.13, reardelt: 0.13, shouldermachine: 0.7, kbpress: 0.3,
  dbrow: 0.46, barrow: 1, pulldown: 1, cablerow: 1, kbrow: 0.42, dbshrug: 0.5, barshrug: 1.5, facepull: 0.4, dbcurl: 0.21, hammer: 0.23, barcurl: 0.53, cablecurl: 0.48, dbextension: 0.35, skull: 0.45, pushdown: 0.5, wristcurl: 0.18, farmer: 0.5, kbfarmer: 0.42,
  cablecrunch: 0.7, woodchop: 0.3, backext: 0.3, deadlift: 2, goblet: 0.5, kbgoblet: 0.46, barsquat: 1.6, dblunge: 0.3, legpress: 2.6, legext: 0.9, hipthrust: 1.8, swing: 0.36, cablekick: 0.25, dbrdl: 0.45, barrdl: 1.4, legcurl: 0.65, kbrdl: 0.62, dbsumo: 0.6, adductormach: 0.8, dbcalf: 0.45, barcalf: 1.3, calfmachine: 1.5
};
/* part du poids du corps réellement soulevée, et nombre de reps d'une personne entraînée */
const BODY = { pushup: [0.64, 35], incpushup: [0.45, 50], declinepush: [0.72, 26], diamond: [0.64, 22], pike: [0.6, 16], pullup: [1, 12], negpullup: [1, 10], chinup: [1, 14], tablerow: [0.55, 22], chairdip: [0.6, 28], squat: [0.75, 60], sumo: [0.75, 55], lunge: [0.75, 35], bulgarian: [0.8, 25], sidelunge: [0.75, 30], singlehinge: [0.55, 25], bridge: [0.45, 50], calfraise: [0.95, 45], slidecurl: [0.45, 22], plank: [0, 120], sideplank: [0, 75], wallsit: [0, 100], deadhang: [1, 75] };
const HARD_ON_JOINTS = new Set(['jumprope', 'lunge', 'bulgarian', 'sidelunge', 'declinepush', 'negpullup', 'pullup', 'chinup', 'diamond', 'pike']);
const sized = () => S.prof.kg >= 30 && S.prof.cm >= 120;
/* poids de référence : au-delà d'un certain poids pour la taille, la force ne suit plus au même rythme */
function refKg() { const { kg: k, cm } = S.prof, top = 25 * (cm / 100) ** 2; return k > top ? top + 0.4 * (k - top) : k; }
/* lourd mais sec, c'est du muscle : pas de restriction si la personne a choisi une silhouette sèche */
const heavy = () => sized() && S.prof.kg > 30 * (S.prof.cm / 100) ** 2 && !(S.prof.fat !== null && S.prof.fat < 2);
const light = () => sized() && S.prof.kg < 18.5 * (S.prof.cm / 100) ** 2;
const sexFactor = e => { const legs = e.p.some(m => MUSCLE[m].side === 'legs'); return S.prof.sex === 'm' ? 1 : S.prof.sex === 'f' ? (legs ? 0.75 : 0.58) : legs ? 0.87 : 0.79; };
/* charge maximale attendue d'une personne entraînée du même gabarit */
const standard = e => RATIO[e.id] && sized() ? RATIO[e.id] * 75 * Math.pow(refKg() / 75, 0.67) * sexFactor(e) : 0;
const stepFor = (e, w = 20) => e.eq.some(q => q === 'bar' || q === 'cable' || q === 'machine') ? 2.5 : e.eq.includes('kb') ? 4 : w < 10 ? 1 : 2;
function startLoad(e, reps) {
  const m = standard(e); if (!m) return 0; const base = [0.42, 0.65, 0.85][S.prof.lvl - 1], r = testScore(lastTest())[MUSCLE[e.p[0]].side], w = m * (r === undefined ? base : (base + Math.max(0.3, Math.min(1, r))) / 2) / (1 + (reps + 3) / 30), s = stepFor(e, w);
  return Math.max(e.eq.includes('bar') ? (w < 20 ? 10 : 20) : s, Math.floor(w / s) * s);
}
/* conseils de réglage d'après la taille */
function fitTip(id) {
  if (!(S.prof.cm >= 120)) return ''; const h = S.prof.cm, c = v => Math.round(v / 5) * 5;
  const wide = c(h * 0.35), step = c(h * 0.45), stance = c(h * 0.24);
  if (['barbench', 'barpress', 'barrow'].includes(id)) return t(`Pour ta taille : mains écartées d’environ ${wide} cm.`, `For your height: hands about ${wide} cm apart.`);
  if (['pullup', 'pulldown'].includes(id)) return t(`Pour ta taille : mains écartées d’environ ${c(h * 0.38)} cm.`, `For your height: hands about ${c(h * 0.38)} cm apart.`);
  if (['lunge', 'dblunge', 'bulgarian'].includes(id)) return t(`Pour ta taille : environ ${step} cm entre les deux pieds.`, `For your height: about ${step} cm between your feet.`);
  if (['squat', 'goblet', 'kbgoblet', 'barsquat'].includes(id)) return t(`Pour ta taille : talons écartés d’environ ${stance} cm.`, `For your height: heels about ${stance} cm apart.`);
  if (['sumo', 'dbsumo'].includes(id)) return t(`Pour ta taille : talons écartés d’environ ${c(h * 0.42)} cm.`, `For your height: heels about ${c(h * 0.42)} cm apart.`);
  return '';
}
const liftedBy = id => BODY[id] && BODY[id][0] && sized() ? Math.round(BODY[id][0] * S.prof.kg) : 0;
function bodyTips() {
  if (!sized()) return []; const r = refKg(), g = k => Math.round(k * r / 5) * 5, out = [];
  out.push([t('Protéines', 'Protein'), t(`Environ ${g(1.6)} à ${g(2)} g par jour, réparties sur les repas.`, `About ${g(1.6)} to ${g(2)} g a day, spread over your meals.`)]);
  const e = S.prof.eq.includes('bar') ? EXO.barsquat : S.prof.eq.includes('db') ? EXO.dbbench : S.prof.eq.includes('kb') ? EXO.kbgoblet : null;
  if (e) out.push([t('Charges de départ', 'Starting loads'), t(`Calculées pour ton gabarit et ton niveau. Exemple, ${tr(e.n).toLowerCase()} : ${kg(startLoad(e, GOALS[S.prof.goal].lo))} kg.`, `Worked out for your build and level. Example, ${tr(e.n).toLowerCase()}: ${kg(startLoad(e, GOALS[S.prof.goal].lo))} kg.`)]);
  out.push([t('Poids du corps', 'Bodyweight'), t(`Une pompe te fait soulever environ ${liftedBy('pushup')} kg, une traction ${liftedBy('pullup')} kg.`, `A push-up makes you lift about ${liftedBy('pushup')} kg, a pull-up ${liftedBy('pullup')} kg.`)]);
  if (heavy()) out.push([t('Articulations', 'Joints'), t('L’appli privilégie les mouvements sans saut et stables : presse, goblet, tirages, pompes mains surélevées.', 'The app favours stable, no-jump moves: presses, goblet squats, rows, incline push-ups.')]);
  if (light()) out.push([t('Énergie', 'Energy'), t('Pour progresser, mange un peu plus les jours d’entraînement. Si tu as perdu du poids sans le vouloir, parles-en à un médecin.', 'To progress, eat a little more on training days. If you lost weight without meaning to, talk to a doctor.')]);
  return out;
}

/* ---------- Effort : la réserve (reps qu'il restait) rend chaque série comparable ---------- */
const RES = 2;                                                           /* réserve supposée quand elle n'est pas notée */
const spare = s => s.f ?? RES;
const quality = s => [1, 1, 0.95, 0.8, 0.55][Math.min(4, spare(s))];
/* charge maximale estimée avec la réserve ; pour le poids du corps : reps possibles */
const est = (e, s) => e.u === 's' ? s.r : isLoaded(e) ? s.w * (1 + Math.min(s.r + spare(s), 30) / 30) : s.r + spare(s);
const topEst = (e, sets) => Math.max(0, ...sets.map(k => est(e, k)));

/* ---------- Muscles : acquis qui montent vite au début, puis plafonnent, et reculent à l'arrêt ---------- */
let memo = { key: '' };
function muscleState() {
  const key = [S.sessions.length, iso(), S.sessions.reduce((a, s) => a + s.at % 9973, 0), S.prof.kg, S.prof.sex, S.prof.cm].join(); if (memo.key === key) return memo.v;
  const g = {}, seen = {}, was = {}, now = +clock(), fade = (m, to) => { const idle = (to - seen[m]) / DAY - 10; return idle > 0 ? Math.exp(-0.693 * idle / 70) : 1; };
  inOrder().forEach(s => {
    const n = {}; s.ex.forEach(x => { if (isFlex(x.id)) return; const e = EXO[x.id], q = x.sets.reduce((a, k) => a + quality(k), 0); e.p.forEach(m => { n[m] = (n[m] || 0) + q; }); e.s.forEach(m => { n[m] = (n[m] || 0) + q * 0.4; }); });
    Object.entries(n).forEach(([m, q]) => { if (seen[m]) g[m] *= fade(m, s.at); g[m] = (g[m] || 0) + 0.024 * (1 - Math.exp(-q / 5)) * (1 - (g[m] || 0)); seen[m] = s.at; if (s.at < now - 21 * DAY) was[m] = g[m]; });
  });
  const str = {}; Object.entries(strengths()).forEach(([id, r]) => EXO[id].p.forEach(m => { str[m] = Math.max(str[m] || 0, r); }));
  const v = Object.fromEntries(ALL.map(m => {
    const own = seen[m] ? g[m] * fade(m, now) : 0, x = str[m] ? 0.5 * own + 0.5 * clamp01(str[m] / 1.35) : own, l = Math.min(19.99, x * 20);
    return [m, { x, own, lvl: Math.floor(l) + 1, pct: l % 1, trend: !seen[m] ? 0 : now - seen[m] > 14 * DAY ? -1 : own > (was[m] || 0) * 1.03 + 0.004 ? 1 : 0 }];
  }));
  memo = { key, v }; return v;
}
/* force relative par exercice sur 8 semaines : 1 = personne entraînée du même gabarit */
function strengths() {
  const out = {}; if (!sized()) return out; const from = +clock() - 56 * DAY;
  S.sessions.forEach(s => { if (s.at < from) return; s.ex.forEach(x => { const e = EXO[x.id], top = topEst(e, x.sets); let r = 0; if (isLoaded(e) && e.u === 'r') { const m = standard(e); r = m ? top / m : 0; } else if (BODY[x.id]) { const [share, ref] = BODY[x.id], k = e.u === 's' ? 1 : S.prof.sex === 'f' ? 0.55 : S.prof.sex === 'm' ? 1 : 0.78; r = Math.pow(top / (ref * k), share >= 1 ? 0.75 : 0.85); } if (r) out[x.id] = Math.max(out[x.id] || 0, Math.min(1.5, r)); }); });
  return out;
}
const TIERS = [[0, ['Débutant', 'Beginner']], [0.4, ['Novice', 'Novice']], [0.62, ['Intermédiaire', 'Intermediate']], [0.88, ['Confirmé', 'Experienced']], [1.15, ['Avancé', 'Advanced']], [1.35, ['Élite', 'Elite']]];
/* niveau de force global : moyenne des meilleurs exercices, un par grand groupe */
function strengthTier() {
  const st = strengths(), by = {}; Object.entries(st).forEach(([id, r]) => { const k = MUSCLE[EXO[id].p[0]].side; by[k] = Math.max(by[k] || 0, r); }); const v = Object.values(by); if (!v.length) return null;
  const r = v.reduce((a, b) => a + b, 0) / v.length, i = TIERS.filter(x => r >= x[0]).length - 1; return { r, n: TIERS[i][1], next: TIERS[i + 1] || null };
}

/* ---------- Prochaine série : double progression, réglée par la réserve et le repos ---------- */
const harder = e => swaps(e.id).find(x => x.p[0] === e.p[0] && x.comp === e.comp && !hurts(x.id) && !(heavy() && HARD_ON_JOINTS.has(x.id)) && (isLoaded(x) || (BODY[x.id] && BODY[e.id] && x.u === 'r' && BODY[x.id][1] < BODY[e.id][1] * 0.85)));
const historyOf = id => regular().map(s => ({ at: s.at, sets: (s.ex.find(x => x.id === id) || { sets: [] }).sets })).filter(x => x.sets.length);
function suggest(item) {
  const e = EXO[item.ex], h = historyOf(item.ex), loaded = isLoaded(e), eased = item.easy ? 0.9 : 1, unit = e.u === 's' ? 5 : 1;
  if (e.k === 'flex') return { w: 0, r: item.lo, k: 'flex', why: e.dyn ? t('Lentement, sans forcer, un peu plus loin à chaque passage.', 'Slowly, no forcing, a little further each time.') : t('Tu dois sentir une tension, jamais une douleur. Souffle longuement.', 'You should feel tension, never pain. Breathe out slowly.') };
  if (e.k === 'plyo') { const low = h.length ? Math.min(...h[h.length - 1].sets.map(s => s.r)) : 0; return { w: 0, r: item.easy || !low ? item.lo : Math.max(item.lo, Math.min(item.hi, low + unit)), k: h.length ? 'rep' : 'new', why: e.imp ? t('Chaque saut à fond. Arrête la série dès que tu montes moins haut ou que tu atterris lourdement.', 'Every jump all out. End the set as soon as you jump lower or land heavily.') : t('Chaque rep à fond. Arrête la série dès que tu vas moins vite.', 'Every rep all out. End the set as soon as you slow down.') }; }
  if (!h.length && fromTest(e)) return { w: 0, r: fromTest(e), k: 'new', why: t('Réglé sur ton test, bien en dessous de ton maximum, pour apprendre le geste.', 'Set from your test, well below your maximum, to learn the move.') };
  if (!h.length || (loaded && startLoad(e, item.lo) && !h.some(x => x.sets.some(s => s.w)))) { const w = loaded ? startLoad(e, item.lo) : 0; return { w, r: item.lo, k: 'new', why: w ? t('Estimé pour ton gabarit. Si c’est trop lourd ou trop léger, ajuste dès la première série.', 'Estimated for your build. If it is too heavy or too light, adjust from the first set.') : loaded ? t('Première fois : prends une charge avec laquelle tu pourrais faire 3 reps de plus.', 'First time: pick a load that would leave you 3 reps in reserve.') : t('Première fois : arrête-toi quand tu sens qu’il te reste 3 reps.', 'First time: stop when you feel 3 reps are left.') }; }
  const last = h[h.length - 1], prev = h[h.length - 2], weeks = (+clock() - last.at) / DAY / 7, w = Math.max(...last.sets.map(s => s.w)), top = last.sets.filter(s => s.w === w), low = Math.min(...top.map(s => s.r)), left = top.reduce((a, s) => a + spare(s), 0) / top.length, step = stepFor(e, w);
  /* on n'ajoute une rep que s'il restait assez de marge : la charge suit la force, jamais l'inverse */
  const room = left >= (S.prof.lvl === 1 ? 2 : 1.5), tight = left < 0.5 ? t('Tu étais à la limite : même objectif, pour retrouver de la marge.', 'You were at your limit: same target, to get some room back.') : t('Même objectif, en visant 1 ou 2 reps de marge.', 'Same target, aiming for 1 or 2 reps to spare.');
  const fail = x => x && Math.max(...x.sets.map(s => s.w)) >= w && Math.min(...x.sets.map(s => s.r)) < item.lo && x.sets.some(s => s.f === 0);
  if (loaded && w > 0) {
    if (weeks > 3) { const k = Math.max(0.8, 1 - 0.04 * (weeks - 2)); return { w: round(w * k * eased, step), r: item.lo, k: 'back', why: t(`Reprise après ${Math.round(weeks)} semaines : on repart à ${Math.round(k * 100)} %, ça revient vite.`, `Back after ${Math.round(weeks)} weeks: we restart at ${Math.round(k * 100)}%, it returns fast.`) }; }
    if (item.easy) return { w: round(w * 0.9, step), r: item.lo, k: 'easy', why: t('Séance allégée : 10 % de moins, sans forcer.', 'Light session: 10% less, no grinding.') };
    if (fail(last) && fail(prev)) return { w: Math.min(w - step, round(w * 0.9, step)), r: item.lo + 1, k: 'down', why: t('Deux séances à l’échec sous la cible : on redescend de 10 % pour repartir proprement.', 'Two sessions to failure below target: drop 10% and build back cleanly.') };
    /* fourchette de reps changée depuis (autre objectif) : on repart de la charge maximale estimée */
    if (low > item.hi + 3 || low < item.lo - 3) return { w: round(topEst(e, last.sets) / (1 + (item.lo + RES) / 30), step), r: item.lo, k: 'calc', why: t(`Charge recalculée pour viser ${item.lo} à ${item.hi} reps.`, `Load worked out again to aim for ${item.lo} to ${item.hi} reps.`) };
    if (low >= item.hi && left >= 1) return { w: w + step, r: item.lo, k: 'up', why: t(`${low} reps partout la dernière fois : on monte de ${kg(step)} kg.`, `${low} reps on every set last time: add ${kg(step)} kg.`) };
    if (left >= 3.5 && low >= item.lo) return { w: w + step, r: Math.max(item.lo, low - 1), k: 'up', why: t('Il te restait au moins 4 reps : la charge est trop légère.', 'You had at least 4 reps left: the load is too light.') };
    return { w, r: Math.max(item.lo, Math.min(item.hi, low + (room ? 1 : 0))), k: 'rep', why: room ? t('Même charge, une rep de plus que la dernière fois.', 'Same load, one more rep than last time.') : tight };
  }
  if (weeks > 3 || item.easy) return { w, r: Math.max(unit, Math.round(low * 0.8 / unit) * unit), k: item.easy ? 'easy' : 'back', why: item.easy ? t('Séance allégée : 20 % de moins.', 'Light session: 20% less.') : t('Reprise : on repart un peu plus bas.', 'Coming back: we start a little lower.') };
  /* poids du corps devenu trop facile : on nomme la variante suivante */
  if (e.u === 'r' && low >= item.hi + 5) { const x = harder(e); if (x) return { w, r: low, k: 'rep', why: t(`Plus de ${item.hi + 4} reps : passe à plus dur, par exemple ${tr(x.n).toLowerCase()}.`, `Over ${item.hi + 4} reps: move to something harder, like ${tr(x.n).toLowerCase()}.`) }; }
  return { w, r: low + (room ? unit : 0), k: 'rep', why: room ? t(e.u === 's' ? '5 secondes de plus que la dernière fois.' : 'Une rep de plus que la dernière fois.', e.u === 's' ? '5 seconds more than last time.' : 'One more rep than last time.') : tight };
}
/* série suivante dans la même séance, d'après celle qui vient d'être faite */
function nextSet(item, p) {
  const e = EXO[item.ex], step = stepFor(e, p.w); if (e.k) return { w: 0, r: p.r, why: suggest(item).why };
  if (isLoaded(e) && p.w && p.f === 0 && p.r < item.lo) return { w: Math.max(step, Math.min(p.w - step, round(p.w * 0.93, step))), r: item.lo, why: t('À bout avant la cible : on allège pour garder une bonne technique.', 'Out of reps before the target: we go lighter to keep good form.') };
  if (isLoaded(e) && p.w && p.f === 4 && !item.easy) return { w: p.w + step, r: p.r, why: t('Encore 4 reps possibles : on monte un peu.', '4 reps still in the tank: we go up a little.') };
  return { w: p.w, r: p.r, why: p.f === 0 ? t('Tu étais à bout : vise une rep de moins si la technique lâche.', 'You were at your limit: aim for one rep less if form slips.') : t('Même charge, même nombre de reps.', 'Same load, same number of reps.') };
}
/* échauffement avant le premier gros mouvement chargé */
function warmup(item, w) { const e = EXO[item.ex]; if (!e.comp || !isLoaded(e) || w < 14) return ''; const s = stepFor(e, w), a = round(w * 0.5, s), b = round(w * 0.75, s); return t(`Échauffement : 8 reps à ${kg(a)} kg, puis 4 à ${kg(b)} kg.`, `Warm-up: 8 reps at ${kg(a)} kg, then 4 at ${kg(b)} kg.`); }

/* ---------- Objectifs à 8 semaines ---------- */
const PACE = [0.013, 0.006, 0.003];                                      /* progrès réaliste par semaine : débutant, intermédiaire, avancé */
function paceOf(id) {
  const h = historyOf(id).filter(x => x.at > +clock() - 56 * DAY).map(x => [x.at / DAY / 7, topEst(EXO[id], x.sets)]), p = PACE[S.prof.lvl - 1]; if (h.length < 4 || h[h.length - 1][0] - h[0][0] < 2) return p;
  const n = h.length, mx = h.reduce((a, x) => a + x[0], 0) / n, my = h.reduce((a, x) => a + x[1], 0) / n, sl = h.reduce((a, x) => a + (x[0] - mx) * (x[1] - my), 0) / h.reduce((a, x) => a + (x[0] - mx) ** 2, 0) / my;
  return Math.max(p * 0.6, Math.min(p * 1.8, (sl + p) / 2));
}
function makeGoal(id) {
  const e = EXO[id], h = historyOf(id); if (!h.length) return null; const last = h.slice(-3).flatMap(x => x.sets), best = last.reduce((a, s) => !a || est(e, s) > est(e, a) ? s : a, null), k = Math.pow(1 + paceOf(id), 8), start = iso(), end = addDays(start, 56);
  if (isLoaded(e) && e.u === 'r') { if (!best.w) return null; const r = Math.max(GOALS[S.prof.goal].lo, Math.min(12, best.r)), s = stepFor(e, best.w), w = Math.max(best.w + s, round(est(e, best) * k / (1 + (r + 1) / 30), s)); return { id, w, r, w0: best.w, r0: best.r, start, end }; }
  const unit = e.u === 's' ? 5 : 1; return { id, w: e.u === 's' ? best.w : 0, r: Math.max(best.r + 2 * unit, Math.round(best.r * (1 + (k - 1) * 2.5) / unit) * unit), w0: best.w, r0: best.r, start, end };
}
const goalPower = (e, w, r) => isLoaded(e) && e.u === 'r' ? w * (1 + r / 30) : r;
function goalState(g) {
  const e = EXO[g.id]; let now = goalPower(e, g.w0, g.r0); S.sessions.forEach(s => { if (s.date >= g.start) s.ex.forEach(x => { if (x.id === g.id) x.sets.forEach(k => { now = Math.max(now, goalPower(e, k.w, k.r)); }); }); });
  const a = goalPower(e, g.w0, g.r0), b = goalPower(e, g.w, g.r), v = clamp01((now - a) / (b - a)), time = clamp01((+day(iso()) - +day(g.start)) / (+day(g.end) - +day(g.start)));
  return { v, time, done: now >= b - 1e-6, late: v < time - 0.3, left: Math.max(0, Math.round((+day(g.end) - +day(iso())) / DAY)) };
}
/* jusqu'à 3 objectifs : les exercices les plus suivis, un par partie du corps */
function refreshGoals() {
  S.goals = S.goals.filter(g => EXO[g.id]); const n = {}; regular().slice(-12).forEach(s => s.ex.forEach(x => { if (!EXO[x.id].k) n[x.id] = (n[x.id] || 0) + 1; }));
  const used = new Set(S.goals.map(g => MUSCLE[EXO[g.id].p[0]].side)), ids = Object.keys(n).filter(id => n[id] >= 2 && !S.goals.some(g => g.id === id) && !S.noGoal[id]).sort((a, b) => (EXO[b].comp - EXO[a].comp) || n[b] - n[a]);
  for (const id of ids) { if (S.goals.length >= 3) break; const side = MUSCLE[EXO[id].p[0]].side; if (used.has(side)) continue; const g = makeGoal(id); if (g) { S.goals.push(g); used.add(side); } }
}
/* après une séance : objectifs atteints (récompensés) ou expirés (recalculés sans pénalité) */
function settleGoals() {
  const won = []; S.goals = S.goals.filter(g => { const s = goalState(g); if (s.done) { won.push(g); S.won = [{ id: g.id, w: g.w, r: g.r, w0: g.w0, r0: g.r0, start: g.start, at: iso() }, ...S.won].slice(0, 40); return false; } return s.left > 0; }); refreshGoals(); return won;
}
/* ce qui change aujourd'hui par rapport à la dernière fois */
function todayAim(items) {
  const l = items.filter(i => !EXO[i.ex].k).map(i => ({ i, s: suggest(i) })), hit = l.find(x => x.s.k === 'up') || l.find(x => x.s.k === 'rep' && EXO[x.i.ex].comp) || l.find(x => x.s.k === 'rep') || l[0]; if (!hit) return '';
  return `${tr(EXO[hit.i.ex].n)}, ${setText(hit.i.ex, hit.s)}`;
}

/* ---------- Récupération et surmenage ---------- */
/* le cardio compte dans la même balance que la musculation */
const loadUnits = s => Cardio.units(s) + s.ex.reduce((n, x) => isFlex(x.id) ? n : n + x.sets.reduce((a, k) => a + [1.25, 1.1, 1, 0.8, 0.6][Math.min(4, spare(k))] * (EXO[x.id].comp ? 1.2 : 0.8), 0), 0);
const FEEL = { good: ['En forme', 'Feeling good'], tired: ['Fatigué', 'Tired'], empty: ['Vidé', 'Drained'] };
const ZONES = {
  shoulder: { n: ['Épaule', 'Shoulder'], m: ['shoulders', 'chest'], x: ['dbextension', 'skull', 'chairdip', 'pullup', 'negpullup', 'chinup', 'deadhang', 'hangraise', 'pulldown', 'barsquat', 'ytraise', 'woodchop', 'sideplank', 'diamond', 'facepull', 'bandpull', 'birddog', 'plank', 'swing', 'burpee', 'mountain', 'medslam', 'medtwist', 'tristretch', 'inchworm', 'childpose', 'cobra', 'greatest', 'sidebend'] },
  elbow: { n: ['Coude', 'Elbow'], m: ['triceps', 'biceps', 'forearms'], x: ['pullup', 'negpullup', 'chinup', 'pushup', 'declinepush', 'pike', 'dbrow', 'kbrow', 'barrow', 'tablerow', 'burpee', 'medslam'] },
  wrist: { n: ['Poignet', 'Wrist'], m: ['forearms'], x: ['pushup', 'incpushup', 'declinepush', 'diamond', 'pike', 'taps', 'chairdip', 'barcurl', 'barbench', 'barpress', 'birddog', 'kbpress', 'skull', 'plyopush', 'incplyopush', 'burpee', 'mountain', 'medchest', 'catcow', 'cobra', 'inchworm', 'greatest'] },
  back: { n: ['Bas du dos', 'Lower back'], m: ['lowerback'], x: ['barrow', 'barsquat', 'dbrdl', 'barrdl', 'kbrdl', 'singlehinge', 'swing', 'reardelt', 'barpress', 'hipthrust', 'legpress', 'legraise', 'twist', 'woodchop', 'goblet', 'kbgoblet', 'dbrow', 'kbrow', 'barcalf', 'farmer', 'kbfarmer', 'medslam', 'medtwist', 'hamstretch', 'cobra', 'inchworm', 'greatest'] },
  hip: { n: ['Hanche', 'Hip'], m: ['adductors', 'glutes'], x: ['squat', 'goblet', 'kbgoblet', 'barsquat', 'legpress', 'legraise', 'hangraise', 'bicycle', 'singlehinge', 'lunge', 'dblunge', 'bulgarian', 'sidelunge', 'mountain', 'highknees', 'legswing', 'hipflex', 'greatest'] },
  knee: { n: ['Genou', 'Knee'], m: ['quads', 'adductors'], x: ['jumprope', 'slidecurl', 'legcurl', 'cablecrunch', 'birddog', 'childpose', 'catcow', 'figure4', 'mountain'] },
  ankle: { n: ['Cheville', 'Ankle'], m: ['calves'], x: ['squat', 'goblet', 'kbgoblet', 'barsquat', 'lunge', 'dblunge', 'bulgarian', 'sidelunge', 'sumo', 'dbsumo', 'farmer', 'kbfarmer', 'singlehinge', 'swing', 'greatest'] }
};
/* un choc à la réception remonte dans toute la jambe et le bas du dos */
const SHOCK = ['ankle', 'knee', 'hip', 'back'], lands = id => EXO[id].imp > 0 && id !== 'plyopush';
const hurts = id => Object.keys(S.pain).some(z => ZONES[z].x.includes(id) || (SHOCK.includes(z) && lands(id)) || EXO[id].p.some(m => ZONES[z].m.includes(m)));
const eased = () => S.light && S.light >= iso();
function recovery() {
  const l = inOrder().filter(s => lifted(s) || s.cardio), now = +clock(), sum = (a, b) => l.reduce((n, s) => { const d = (now - s.at) / DAY; return d >= a && d < b ? n + loadUnits(s) : n; }, 0), why = []; let risk = 0;
  const add = (p, txt, fix) => { risk += p; why.push({ p, txt, fix }); }, age = l.length ? (now - l[0].at) / DAY : 0, week = sum(0, 7), base = age >= 21 ? sum(7, 35) / Math.min(4, (age - 7) / 7) : 0, ratio = base > 8 ? week / base : null;
  if (ratio > 1.3) add(ratio > 1.8 ? 45 : ratio > 1.5 ? 32 : 15, t(`Charge des 7 derniers jours : ${ratio.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} fois ton habitude.`, `Load over the last 7 days: ${ratio.toFixed(1)} times your usual.`), t('Reviens vers ton volume habituel, puis monte de 10 % par semaine au plus.', 'Go back to your usual volume, then add 10% a week at most.'));
  const recent = l.filter(s => now - s.at < 7 * DAY), sets = recent.flatMap(s => s.ex.flatMap(x => x.sets)), told = sets.filter(s => s.f !== undefined), zero = told.filter(s => s.f === 0).length;
  if (told.length >= 12 && zero / told.length > 0.45) add(16, t(`${Math.round(zero / told.length * 100)} % de tes séries finissent à l’échec.`, `${Math.round(zero / told.length * 100)}% of your sets end in failure.`), t('Garde 1 ou 2 reps en réserve sur la plupart des séries.', 'Keep 1 or 2 reps in reserve on most sets.'));
  const vol = {}; recent.forEach(s => Object.entries(loadOf(s.ex)).forEach(([m, n]) => { vol[m] = (vol[m] || 0) + n; })); const over = ALL.filter(m => vol[m] > Math.max(18, targetOf(m) * 2 + 4)).sort((a, b) => vol[b] - vol[a]), most = over.slice(0, 3).map(m => `${tr(MUSCLE[m].n).toLowerCase()} (${Math.round(vol[m])})`).join(', ') + (over.length > 3 ? t(` et ${over.length - 3} autres`, ` and ${over.length - 3} more`) : '');
  if (over.length) add(Math.min(24, 12 * over.length), t(`Beaucoup de séries cette semaine : ${most}.`, `A lot of sets this week: ${most}.`), t('Laisse ces muscles au repos 2 à 3 jours.', 'Rest these muscles for 2 to 3 days.'));
  /* baisse de performance : deux séances de suite sous le niveau des précédentes */
  const drops = [...new Set(recent.flatMap(s => s.ex.map(x => x.id)))].filter(id => { if (EXO[id].k) return false; const h = historyOf(id).map(x => topEst(EXO[id], x.sets)); if (h.length < 5) return false; const b = Math.max(...h.slice(-5, -2)); return h.slice(-2).every(v => v < b * 0.94); });
  if (drops.length >= 2) add(24, t(`Performances en baisse deux séances de suite : ${drops.slice(0, 2).map(id => tr(EXO[id].n).toLowerCase()).join(', ')}.`, `Performance down two sessions in a row: ${drops.slice(0, 2).map(id => tr(EXO[id].n).toLowerCase()).join(', ')}.`), t('C’est souvent un manque de récupération : sommeil et semaine légère d’abord.', 'Often a lack of recovery: sleep and a light week first.'));
  /* une sortie courte et facile vaut un jour de repos actif */
  const full = d => l.some(s => s.date === d && (lifted(s) || Cardio.units(s) >= 7)); let run = 0; for (let d = addDays(iso(), full(iso()) ? 0 : -1); full(d); d = addDays(d, -1)) run++;
  const fast = recent.filter(s => Cardio.hard(s) && now - s.at < 2.2 * DAY).length; if (fast >= 2) add(16, t(`${fast} séances cardio intenses en deux jours.`, `${fast} hard cardio sessions in two days.`), t('Laisse 48 h entre deux séances dures, et remplis avec du facile.', 'Leave 48 h between hard sessions, and fill in with easy ones.'));
  if (run >= 4) add(run >= 6 ? 34 : 18, t(`${run} jours d’entraînement d’affilée.`, `${run} training days in a row.`), t('Prends au moins un jour complet de repos.', 'Take at least one full rest day.'));
  /* semaines pleines depuis la dernière semaine légère */
  let hard = 0; if (base > 8) for (let k = 0; k < 12 && age > 7 * (k + 1); k++) { if (sum(7 * k, 7 * k + 7) < base * 0.6) break; hard++; }
  if (hard >= 7) add(14, t(`${hard} semaines pleines sans semaine légère.`, `${hard} full weeks without a light one.`), t('Une semaine allégée toutes les 5 à 8 semaines aide à repartir plus haut.', 'A light week every 5 to 8 weeks helps you come back stronger.'));
  const f = S.feel && S.feel.d === iso() ? S.feel.v : null; if (f === 'tired') add(22, t('Tu te sens fatigué aujourd’hui.', 'You feel tired today.'), t('Version allégée, sans aller à l’échec.', 'Light version, no sets to failure.')); if (f === 'empty') add(60, t('Tu te sens vidé aujourd’hui.', 'You feel drained today.'), t('Repose-toi, ta série est protégée.', 'Rest, your streak is protected.'));
  Object.keys(S.pain).forEach(z => add(10, t(`Douleur signalée : ${tr(ZONES[z].n).toLowerCase()}.`, `Pain reported: ${tr(ZONES[z].n).toLowerCase()}.`), t('Les exercices qui la sollicitent sont retirés.', 'Exercises that load it are removed.')));
  if (eased()) risk *= 0.6; const score = Math.round(100 - Math.min(95, risk)), state = score < 45 ? 'rest' : score < 72 ? 'easy' : 'go';
  return { score, state, ratio, week, base, why: why.sort((a, b) => b.p - a.p), known: age >= 21 && l.length >= 6, hard };
}
/* charge d'entraînement par semaine, 10 semaines au plus */
function weeklyLoad() { const l = inOrder(), now = monday(iso()), out = []; if (!l.length) return out; let w = monday(l[0].date); if (w < addDays(now, -63)) w = addDays(now, -63); for (; w <= now; w = addDays(w, 7)) { const end = addDays(w, 6); out.push({ d: w, v: l.reduce((n, s) => s.date >= w && s.date <= end ? n + loadUnits(s) : n, 0), now: w === now }); } return out; }
const STATE = { go: ['Prêt à forcer', 'Ready to push'], easy: ['Lève le pied', 'Ease off'], rest: ['Repos conseillé', 'Rest advised'] };
/* repos accepté : le rendez-vous compte comme tenu, deux fois par semaine au plus */
const canRest = () => Object.keys(S.rests).filter(d => d > addDays(iso(), -7)).length < 2;
/* adapte une séance à l'état du jour : exercices douloureux remplacés, séries réduites */
function adapt(items, easy) {
  const out = [], gone = [];
  items.forEach(i => { let it = Object.assign({}, i); if (hurts(i.ex) || !usable(EXO[i.ex])) { const alt = swaps(i.ex, items.map(x => x.ex).concat(out.map(x => x.ex))).find(x => !hurts(x.id)); if (!alt) { gone.push(i.ex); return; } gone.push(i.ex); it = prescribe(alt, i.sets); } if (easy && !isFlex(it.ex)) { it.sets = Math.max(Math.min(2, it.sets), Math.round(it.sets * 0.6)); it.easy = 1; } out.push(it); });
  return { items: out, gone };
}
