/* Analyse des séances : progression, profil du joueur, points faibles. Aucun affichage ici. */
'use strict';
const DAY = 864e5, WINDOW = 28, NEED = 4;                       /* jours observés, séances avant la première analyse */
const inOrder = () => S.sessions.slice().sort((a, b) => a.at - b.at);
const regular = () => inOrder().filter(s => !s.test);          /* sans les tests, faits au maximum : ils fausseraient les courbes */
const analysed = () => worked().length >= NEED;

/* ---------- Progression ----------
   Indice de départ 100. Chaque exercice est comparé à sa propre première fois, puis on fait la moyenne.
   Un nouvel exercice entre au niveau du moment : l'ajouter ne fait ni monter ni baisser la courbe. */
const KIND = {
  load: e => isLoaded(e) && e.u === 'r',      /* charge maximale estimée, à partir des kilos et des reps */
  hold: e => !isLoaded(e) && !e.k             /* reps au poids du corps et secondes tenues */
};
function indexSeries(kind) {
  const base = {}, cur = {}, out = []; let idx = 100;
  regular().forEach(s => {
    let hit = false;
    s.ex.forEach(x => {
      const e = EXO[x.id]; if (!KIND[kind](e)) return; const p = Math.max(0, ...x.sets.map(k => power(e, k))); if (!p) return;
      if (!base[x.id]) base[x.id] = p / idx; cur[x.id] = p / base[x.id]; hit = true;
    });
    if (!hit) return; const v = Object.values(cur); idx = v.reduce((a, b) => a + b, 0) / v.length;
    const last = out[out.length - 1]; if (last && last.d === s.date) last.v = idx; else out.push({ d: s.date, v: idx });
  });
  return out;
}
const repsIn = s => s.ex.reduce((n, x) => n + (EXO[x.id].u === 'r' ? x.sets.reduce((a, k) => a + k.r, 0) : 0), 0);
/* répétitions par semaine, semaines vides comprises */
function weeklyReps() {
  const l = inOrder().filter(s => !s.cardio); if (!l.length) return []; const by = {}, now = monday(iso()), out = [];
  l.forEach(s => { const w = monday(s.date); by[w] = (by[w] || 0) + repsIn(s); });
  for (let w = monday(l[0].date), i = 0; w <= now && i < 520; w = addDays(w, 7), i++) out.push({ d: w, v: by[w] || 0, now: w === now });
  return out;
}
/* historique d'un exercice, une ligne par jour */
function exoSeries(id) {
  const e = EXO[id], by = {};
  regular().forEach(s => s.ex.forEach(x => { if (x.id === id && x.sets.length) (by[s.date] = by[s.date] || []).push(...x.sets); }));
  return Object.entries(by).map(([d, sets]) => ({ d, sets, kg: Math.max(...sets.map(k => k.w)), top: Math.max(...sets.map(k => k.r)), sum: sets.reduce((a, k) => a + k.r, 0), max: Math.max(...sets.map(k => power(e, k))) }));
}

/* ---------- Séries par muscle et par semaine, sur les 28 derniers jours ---------- */
function weeklySets() {
  const l = inOrder().filter(s => !s.cardio), from = +clock() - WINDOW * DAY, m = {}, last = {};
  l.forEach(s => Object.entries(loadOf(s.ex)).forEach(([k, n]) => { if (n >= 1) last[k] = s.date; if (s.at >= from) m[k] = (m[k] || 0) + n; }));
  const span = l.length ? Math.max(7, Math.min(WINDOW, (+clock() - l[0].at) / DAY + 1)) : 7;
  Object.keys(m).forEach(k => { m[k] = m[k] / span * 7; });
  return { m, last };
}
/* objectif : 10 séries par semaine pour un gros muscle, 7 pour un moyen, 5 pour un petit, ajusté au niveau */
const targetOf = m => Math.round((MUSCLE[m].big >= 7 ? 10 : MUSCLE[m].big >= 4 ? 7 : 5) * [0.7, 1, 1.2][S.prof.lvl - 1]);
const watched = () => S.plan && S.plan.muscles && S.plan.muscles.length ? ALL.filter(m => S.plan.muscles.includes(m)) : ALL;

/* ---------- Points faibles ---------- */
const FACING = { hamstrings: 'quads', quads: 'hamstrings', lats: 'chest', chest: 'lats', biceps: 'triceps', triceps: 'biceps', lowerback: 'abs', abs: 'lowerback' };
/* exercice qui ne progresse plus : au moins 5 passages, aucun progrès sur les 3 derniers ni depuis 14 jours */
function plateau(m) {
  const ids = new Set(S.sessions.filter(s => s.at >= +clock() - 2 * WINDOW * DAY).flatMap(s => s.ex.map(x => x.id)).filter(id => EXO[id].p.includes(m) && !EXO[id].k));
  for (const id of ids) {
    const h = exoSeries(id); if (h.length < 5) continue;
    const best = Math.max(...h.map(x => x.max)), at = h.findIndex(x => x.max >= best - 1e-6);
    if (h.length - 1 - at >= 3 && (+day(h[h.length - 1].d) - +day(h[at].d)) / DAY >= 14) return { id, n: h.length - 1 - at, set: h[at].sets.find(k => power(EXO[id], k) >= best - 1e-6) };
  }
  return null;
}
function weakSpots() {
  if (!analysed()) return [];
  const { m: sets, last } = weeklySets(), ms = watched(), ratio = m => (sets[m] || 0) / targetOf(m), mean = ms.reduce((a, m) => a + Math.min(1.2, ratio(m)), 0) / ms.length, out = [];
  ms.filter(m => !Object.keys(S.pain).some(z => ZONES[z].m.includes(m))).forEach(m => {      /* une zone douloureuse n'est jamais « en retard » */
    const n = Math.round(sets[m] || 0), goal = targetOf(m), r = ratio(m), f = FACING[m], gap = `${n}/${goal}`; let score = 0, why = '', fix = '', tag = '';
    const more = Math.min(4, Math.max(1, goal - n)), add = t(`Ajoute ${pl(more, 'série', 'séries')} par semaine${goal - n > 4 ? ' pour commencer' : ''}.`, `Add ${pl(more, 'set', 'sets')} a week${goal - n > 4 ? ' to start with' : ''}.`);
    if (!sets[m]) { score = 1; tag = t('à l’arrêt', 'idle'); fix = add; const ago = last[m] ? Math.round((+day(iso()) - +day(last[m])) / DAY) : 0; why = ago ? t(`Pas travaillé depuis ${ago} jours.`, `Not trained for ${ago} days.`) : t('Jamais travaillé jusqu’ici.', 'Never trained so far.'); }
    else if (r < 0.65 && r < mean * 0.85) { score = 0.45 + (1 - r) * 0.5; tag = t(`${gap} séries`, `${gap} sets`); fix = add; why = t(`${pl(n, 'série', 'séries')} par semaine, il en faudrait ${goal}.`, `${pl(n, 'set', 'sets')} a week, ${goal} would be right.`); }
    if (score && f && ms.includes(f) && sets[f] > (sets[m] || 0) * 2 && sets[m]) { score += 0.15; why += ' ' + t(`Au moins deux fois moins que le muscle opposé, ${tr(MUSCLE[f].n).toLowerCase()}.`, `Less than half of the opposing muscle, ${tr(MUSCLE[f].n).toLowerCase()}.`); }
    if (!score) { const p = plateau(m); if (p) { score = 0.42; tag = t('bloqué', 'stuck'); why = t(`${tr(EXO[p.id].n)} : ${setText(p.id, p.set)} reste ton maximum depuis ${p.n} séances.`, `${tr(EXO[p.id].n)}: ${setText(p.id, p.set)} has been your best for ${p.n} sessions.`); fix = t('Change d’exercice, ou allège de 10 % une semaine avant de remonter.', 'Swap the exercise, or drop 10% for a week before building back up.'); } }
    if (score) out.push({ m, score: score * (0.8 + MUSCLE[m].big / 50), why, fix, tag });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

/* ---------- Profil du joueur : cinq notes sur 100, six avec du cardio ---------- */
/* moyenne des 3 dernières séances : une mauvaise journée ne fait pas chuter la note */
const gain = a => a.length ? a.slice(-3).reduce((n, x) => n + x.v, 0) / Math.min(3, a.length) / 100 - 1 : null;
const pct = g => `${Math.abs(g) < 0.005 ? '' : g > 0 ? '+' : '−'}${nb(Math.abs(g) * 100)}${t(' %', '%')}`;
function playerStats() {
  const { m: sets } = weeklySets(), ms = watched(), load = gain(indexSeries('load')), hold = gain(indexSeries('hold')), clamp = v => Math.round(Math.max(0, Math.min(1, v)) * 100);
  const pairs = [['quads', 'hamstrings'], ['chest', 'lats'], ['biceps', 'triceps'], ['abs', 'lowerback']].filter(p => p.every(m => ms.includes(m)) && p.some(m => sets[m]));
  const even = pairs.map(([a, b]) => Math.min(sets[a] || 0, sets[b] || 0) / Math.max(sets[a] || 0, sets[b] || 0));
  const l = inOrder(); let due = 0, kept = 0;
  if (l.length) for (let i = WINDOW; i >= 0; i--) { const d = addDays(iso(), -i); if (d < l[0].date || !isSlot(d) || (d === iso() && !held(d))) continue; due++; if (held(d)) kept++; }
  const full = ms.filter(m => (sets[m] || 0) >= targetOf(m) * 0.95).length, tier = strengthTier(), heart = Cardio.score(), fitn = Cardio.fitness();
  return [
    tier ? { k: 'force', n: t('Force', 'Strength'), v: clamp(tier.r / 1.35), d: t(`${tr(tier.n)} pour ton gabarit${load === null ? '' : `, ${pct(load)} depuis tes débuts`}`, `${tr(tier.n)} for your build${load === null ? '' : `, ${pct(load)} since you started`}`) } : { k: 'force', n: t('Force', 'Strength'), v: load === null ? 0 : clamp(1 - Math.exp(-load / 0.4)), d: load === null ? t('Se mesure sur les exercices avec charge', 'Measured on loaded exercises') : t(`${pct(load)} de charge depuis tes débuts`, `${pct(load)} load since you started`) },
    { k: 'hold', n: t('Endurance', 'Endurance'), v: hold === null ? 0 : clamp(1 - Math.exp(-hold / 0.5)), d: hold === null ? t('Se mesure au poids du corps et au temps', 'Measured on bodyweight and timed exercises') : t(`${pct(hold)} de reps et de temps tenu depuis tes débuts`, `${pct(hold)} reps and hold time since you started`) },
    ...(heart === null ? [] : [{ k: 'cardio', n: t('Cardio', 'Cardio'), v: clamp(heart), d: `${fitn ? t(`VO2max estimée ${Math.round(fitn.v)}, `, `Estimated VO2max ${Math.round(fitn.v)}, `) : ''}${t(`${Math.round(Cardio.habit())} min par semaine`, `${Math.round(Cardio.habit())} min a week`)}` }]),
    { k: 'volume', n: t('Volume', 'Volume'), v: clamp(ms.reduce((a, m) => a + Math.min(1, (sets[m] || 0) / targetOf(m)), 0) / ms.length), d: t(`${full} muscles sur ${ms.length} ont assez de séries`, `${full} of ${ms.length} muscles get enough sets`) },
    { k: 'balance', n: t('Équilibre', 'Balance'), v: clamp(even.length ? even.reduce((a, b) => a + b, 0) / even.length : 0), d: t('Muscles opposés travaillés autant l’un que l’autre', 'Opposing muscles trained equally') },
    { k: 'steady', n: t('Régularité', 'Consistency'), v: clamp(due ? kept / due : 0), d: t(`${pl(kept, 'rendez-vous tenu', 'rendez-vous tenus')} sur ${due} en 4 semaines`, `${kept} of ${due} planned days kept in 4 weeks`) }
  ];
}

/* ---------- Évolution du personnage ---------- */
/* palier continu, de 0 à 6,4 : un rang tous les 5 niveaux */
const within = xp => { const l = levelOf(xp); return (xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l)); };
const tierOf = xp => Math.min(6.4, (levelOf(xp) - 1 + within(xp)) / 5);
const rankAt = l => Math.min(RANKS.length - 1, Math.floor((l - 1) / 5));
const growth = () => Object.fromEntries(Object.entries(muscleState()).map(([m, x]) => [m, Math.min(1, x.x * 1.15)]));
const RANK_FX = [
  ['Un hologramme instable, une barre simple.', 'An unstable hologram, a plain bar.'],
  ['Des circuits se tracent entre les muscles, un reflet parcourt la barre.', 'Circuits trace the muscles, a glint runs along the bar.'],
  ['Le courant circule sur le corps, des arcs traversent la barre.', 'Current flows over the body, arcs cross the bar.'],
  ['Un halo et un premier anneau apparaissent, la barre crache des étincelles.', 'A halo and a first ring appear, the bar throws sparks.'],
  ['Un réacteur s’allume dans la poitrine, et un cœur au bout de la barre.', 'A reactor lights up in the chest, and a core at the tip of the bar.'],
  ['Du plasma remonte sur la peau, la barre prend feu.', 'Plasma climbs the skin, the bar catches fire.'],
  ['Tout passe à l’or : couronne, double orbite, barre en fusion.', 'Everything turns to gold: crown, double orbit, molten bar.']
];
