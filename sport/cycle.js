/* Programme vivant : matériel du moment, blocs d'entraînement et évolutions contre la stagnation. Aucun affichage ici.
   Une évolution se calcule à partir des séances, s'explique en une phrase et peut toujours être annulée. */
'use strict';

/* ---------- Matériel : un jeu par lieu, on passe de l'un à l'autre en un appui ---------- */
const PLACES = { home: ['Maison', 'Home'], gym: ['Salle', 'Gym'], away: ['Ailleurs', 'Elsewhere'] };
const GYM = ['db', 'bar', 'bench', 'kb', 'pullup', 'cable', 'machine', 'box', 'ball'];
const eqOf = p => p === S.prof.place ? S.prof.eq : S.prof.places[p] || (p === 'gym' ? GYM : []);
/* change le matériel, puis adapte le programme et la séance en cours ; renvoie le nombre d'exercices remplacés */
function setEq(eq, place = S.prof.place) {
  const p = S.prof; p.places[p.place] = p.eq; p.place = place; p.eq = Object.keys(EQUIP).filter(k => eq.includes(k)); p.places[place] = p.eq;
  const n = refit(); save(); return n;
}
/* Chaque exercice garde en mémoire celui d'origine (o) : si le matériel revient, il revient aussi.
   Sans le matériel requis : même muscle, autre exercice. Avec du matériel en plus : une version chargée remplace le poids du corps. */
function stand(base, taken, more, ms = []) {
  const e = EXO[base], ok = usable(e), l = swaps(base, taken).filter(x => !hurts(x.id) && !(heavy() && HARD_ON_JOINTS.has(x.id)));
  if (ok && (isLoaded(e) || !more.length || e.k)) return base;
  const near = l.filter(x => x.p[0] === e.p[0]).sort((a, b) => (b.comp === e.comp) - (a.comp === e.comp) || isLoaded(b) - isLoaded(a));
  if (ok) { const x = near.find(y => isLoaded(y) && y.eq.some(q => more.includes(q))); return x ? x.id : base; }
  if (near.length || l.length) return (near[0] || l[0]).id;
  /* plus rien pour ce muscle : un autre exercice pour la même séance */
  const any = LIFTS.find(x => usable(x) && !taken.includes(x.id) && !hurts(x.id) && x.p.some(m => ms.includes(m))); return any ? any.id : base;
}
function refit() {
  let n = 0; const more = p => S.prof.eq.filter(q => !p.eq.includes(q));
  if (S.plan) S.plan.days.forEach(d => {
    const taken = d.items.map(i => i.o || i.ex);
    d.items = d.items.map((i, k) => {
      const base = i.o || i.ex, id = stand(base, taken, more(S.plan), d.m); taken[k] = id; if (id === i.ex) return i; n++;
      const back = id === base; return Object.assign({}, back && i.keep ? i.keep : prescribe(EXO[id], i.sets), { sets: i.sets }, back ? {} : { o: base, keep: i.keep || { ex: i.ex, lo: i.lo, hi: i.hi, rest: i.rest } });
    });
  });
  if (S.active) { const a = S.active, taken = a.items.map(i => i.ex); a.items = a.items.map((i, k) => { if (i.log.length || usable(EXO[i.ex])) return i; const id = stand(i.ex, taken, []); if (id === i.ex) return i; taken[k] = id; n++; return Object.assign(prescribe(EXO[id], i.sets), { log: [] }, i.easy ? { easy: 1 } : {}); }); }
  return n;
}
const blocked = i => !usable(EXO[i.ex]);

/* ---------- Blocs : quelques semaines dans une même fourchette de reps, puis on change ---------- */
const BLOCKS = {
  muscle:    [{ n: ['Volume', 'Volume'], lo: 8, hi: 12, k: 1 }, { n: ['Charge', 'Load'], lo: 6, hi: 9, k: 1.3 }, { n: ['Densité', 'Density'], lo: 12, hi: 15, k: 0.7 }],
  force:     [{ n: ['Force', 'Strength'], lo: 4, hi: 6, k: 1 }, { n: ['Volume', 'Volume'], lo: 6, hi: 8, k: 0.8 }, { n: ['Intensité', 'Intensity'], lo: 3, hi: 5, k: 1.2 }],
  endurance: [{ n: ['Endurance', 'Endurance'], lo: 15, hi: 20, k: 1 }, { n: ['Puissance', 'Power'], lo: 12, hi: 15, k: 1.3 }, { n: ['Longue durée', 'Long sets'], lo: 20, hi: 25, k: 0.8 }]
};
/* un débutant alterne seulement les deux premiers : la troisième fourchette demande une technique sûre */
const blocksOf = () => BLOCKS[S.prof.goal].slice(0, S.prof.lvl === 1 ? 2 : 3);
const blockAt = (k = S.plan ? S.plan.block : 0) => { const l = blocksOf(); return l[(k || 0) % l.length]; };
const blockLen = () => [8, 6, 5][S.prof.lvl - 1];
/* semaines réellement entraînées depuis le début du bloc : une coupure ne compte pas */
const blockWeeks = () => S.plan ? new Set(worked().filter(s => s.date >= S.plan.at).map(s => monday(s.date))).size : 0;
const planSig = () => [S.prof.days.length, S.prof.min, S.prof.lvl, ...(S.prof.sport ? [S.prof.sport] : [])].join('/');

/* ---------- Feuille de route : ce qui a été fait, où l'on en est et ce qui est prévu, semaine par semaine ---------- */
/* garde la trace du bloc qui se termine */
function closedBlocks(p) { const b = blockAt(p.block), h = p.hist || []; return p.at < iso() ? [...h, { at: p.at, end: iso(), n: b.n, lo: b.lo, hi: b.hi }].slice(-8) : h; }
/* charge ou reps attendues à un moment de l'objectif ; f : part du temps écoulée, 0 à 1 */
function goalAt(g, f) {
  const e = EXO[g.id], a = goalPower(e, g.w0, g.r0), v = a + (goalPower(e, g.w, g.r) - a) * f;
  /* les reps montent d'abord, la charge ensuite : le but n'apparaît jamais avant l'échéance */
  if (isLoaded(e) && e.u === 'r') { if (f >= 1) return { w: g.w, r: g.r }; const s = stepFor(e, g.w0), w = Math.max(g.w0, Math.floor(v / (1 + g.r / 30) / s + 1e-6) * s); return { w, r: Math.max(1, Math.round((v / w - 1) * 30)) }; }
  return { w: g.w0, r: Math.round(v) };
}
/* part du temps de l'objectif écoulée à la date d */
const goalTime = (g, d) => clamp01((+day(d) - +day(g.start)) / (+day(g.end) - +day(g.start)));
/* meilleurs résultats successifs depuis le départ de l'objectif : [{ d, v }], v de 0 (départ) à 1 (but) et au-delà */
function goalTrail(g) {
  const e = EXO[g.id], a = goalPower(e, g.w0, g.r0), b = goalPower(e, g.w, g.r); let top = 0, set = { w: g.w0, r: g.r0 }; const out = [{ d: g.start, v: 0, set }];
  inOrder().forEach(s => { if (s.date < g.start) return; s.ex.forEach(x => { if (x.id !== g.id || !x.sets.length) return; x.sets.forEach(k => { const v = (goalPower(e, k.w, k.r) - a) / (b - a); if (v > top) { top = v; set = k; } }); const l = out[out.length - 1]; if (l.d === s.date) { l.v = top; l.set = set; } else out.push({ d: s.date, v: top, set }); }); }); return out;
}
/* avance (positive) ou retard en semaines, et date probable au rythme actuel */
function goalPace(g) {
  const s = goalState(g), weeks = (s.v - s.time) * 8, go = s.time > 0.12 && s.v > 0.04 ? addDays(g.start, Math.round(56 * s.time / s.v)) : null;
  return { ...s, weeks, eta: go && go <= addDays(g.end, 84) ? go : null };
}
function roadmap() {
  const p = S.plan, now = monday(iso()), hist = p.hist || [], len = blockLen(), trained = S.sessions.some(s => !s.cardio && s.date >= now), w = Math.max(1, blockWeeks() + (trained ? 0 : 1)), left = Math.max(1, len - w + 1);
  const from = [p.at, ...hist.map(h => h.at), ...S.goals.map(g => g.start)].sort()[0], first = [monday(from), addDays(now, -42)].sort()[1];
  const until = [addDays(now, 7 * (left + 4)), ...S.goals.map(g => g.end)].sort().pop(), n = Math.max(10, Math.min(15, Math.round((+day(monday(until)) - +day(first)) / DAY / 7) + 1)), at = d => Math.round((+day(d) - +day(first)) / DAY) / 7;
  const blocks = hist.map(h => ({ a: at(h.at), b: at(h.end), n: h.n, lo: h.lo, hi: h.hi, past: 1 })), cur = blockAt(); let pos = at(now) + left;
  blocks.push({ a: at(p.at), b: pos, n: cur.n, lo: cur.lo, hi: cur.hi, now: 1, w, len });
  for (let k = 1; pos < n; k++) { const b = blockAt((p.block || 0) + k); blocks.push({ a: pos, b: pos + len, n: b.n, lo: b.lo, hi: b.hi, next: 1 }); pos += len; }
  const seen = blocks.filter(b => b.b > 0 && b.a < n && b.b > b.a).map(b => Object.assign(b, { a: Math.max(0, b.a), b: Math.min(n, b.b) }));
  const weeks = Array.from({ length: n }, (_, i) => {
    const d = addDays(first, 7 * i), end = addDays(d, 6), b = seen.filter(x => x.a < i + 1 && x.b > i).pop() || null;
    return { d, end, b, now: d === now, past: d < now, done: new Set(S.sessions.filter(s => !s.cardio && s.date >= d && s.date <= end).map(s => s.date)).size, cardio: Cardio.outlook(d), plan: S.prof.days.length, light: d === now ? eased() : d > now && !!b && !!b.next && Math.round(b.a) === i };
  });
  return { first, n, today: at(iso()) + 0.07, blocks: seen, weeks, goals: S.goals.map(g => ({ g, a: Math.max(0, at(g.start)), b: Math.min(n, at(g.end)), s: goalPace(g) })) };
}

/* ---------- Stagnation : trois passages de suite sans dépasser les précédents ---------- */
function stalled(id) {
  if (EXO[id].k) return 0; const e = EXO[id], h = historyOf(id).filter(x => x.at > +clock() - 75 * DAY); if (h.length < 5) return 0;
  const v = h.map(x => topEst(e, x.sets)), wk = (h[h.length - 1].at - h[h.length - 4].at) / DAY / 7, best = Math.max(...v.slice(0, -3)), now = Math.max(...v.slice(-3));
  return wk >= 1.9 && now <= best * (1 + PACE[S.prof.lvl - 1] * wk * 0.35) ? Math.max(2, Math.round(wk)) : 0;
}
/* autre exercice pour le même muscle, de préférence pas fait récemment */
function variation(id, taken) {
  const e = EXO[id], seen = new Set(S.sessions.slice(-18).flatMap(s => s.ex.map(x => x.id)));
  return swaps(id, taken).filter(x => x.p[0] === e.p[0] && x.u === e.u && !hurts(x.id) && !(heavy() && HARD_ON_JOINTS.has(x.id)) && (isLoaded(x) || !isLoaded(e))).sort((a, b) => (b.comp === e.comp) - (a.comp === e.comp) || seen.has(a.id) - seen.has(b.id))[0] || null;
}

/* ---------- Évolutions ---------- */
/* small : réglage d'un exercice, appliqué tout seul en mode automatique ; les autres sont toujours proposées */
function evolutions() {
  const p = S.plan, out = []; if (!p || S.paused) return out;
  const today = iso(), r = recovery(), weeks = blockWeeks(), low = x => tr(x).toLowerCase();
  const add = (id, small, n, why, go) => { if (!(S.skip[id] >= today)) out.push({ id, small, n, why, go }); };
  const each = (id, f) => p.days.forEach(d => { d.items = d.items.map(i => i.ex === id ? f(i, d) : i); });

  if (p.sig && p.sig !== planSig()) add('setup', false, ['Programme à mettre à jour', 'Programme to update'], ['Tes jours, ta durée ou ton niveau ont changé. Les exercices que tu suis déjà sont gardés en priorité.', 'Your days, length or level have changed. Exercises you already follow are kept first.'], () => renew());

  /* fatigue avant tout : on ne relance pas un exercice sur un corps épuisé. Un changement de bloc contient déjà sa semaine légère */
  const settled = p.at <= addDays(today, -21), ids = [...new Set(p.days.flatMap(d => d.items.filter(i => !i.o).map(i => i.ex)))], stuck = settled ? ids.filter(stalled) : [];
  /* presque tout plafonne : c'est le bloc entier qu'il faut changer, pas chaque exercice un par un */
  const flat = stuck.length >= 5 && stuck.length >= ids.length * 0.35 && weeks >= 3, turn = (weeks > blockLen() || flat) && r.score >= 60 && !(S.skip.block >= today);
  if (!eased() && r.known && !turn && (r.hard >= 7 || r.score < 55)) add('light', false, ['Une semaine légère', 'A light week'], r.hard >= 7 ? [`${r.hard} semaines pleines d’affilée. Sept jours à 60 % des séries, et tu repars plus haut.`, `${r.hard} full weeks in a row. Seven days at 60% of your sets, and you come back stronger.`] : ['Ta récupération est basse. Sept jours allégés valent mieux qu’un nouvel exercice.', 'Your recovery is low. Seven lighter days beat a new exercise.'], () => { S.light = addDays(today, 6); });
  if (r.score >= 60 && !eased()) {
    if (turn) { const b = blockAt((p.block || 0) + 1), ease = r.hard >= 4; add('block', false, [`Nouveau bloc : ${b.n[0].toLowerCase()}`, `New block: ${b.n[1].toLowerCase()}`], [`${weeks > blockLen() ? `${weeks - 1} semaines dans la même fourchette` : `${stuck.length} exercices ne montent plus`}. On passe à ${b.lo} à ${b.hi} reps, en gardant les exercices qui progressent${ease ? '. La première semaine est légère' : ''}.`, `${weeks > blockLen() ? `${weeks - 1} weeks in the same range` : `${stuck.length} exercises have stopped going up`}. Moving to ${b.lo} to ${b.hi} reps, keeping the exercises that progress${ease ? '. The first week is light' : ''}.`], () => { renew({ next: true }); if (ease) S.light = addDays(today, 6); }); }
    const fresh = new Set(); if (!turn || weeks > blockLen() + 2) stuck.forEach(id => {
      const x = p.tried[id], wk = stalled(id); if (!wk || (x && x.d > addDays(today, -28))) return; const e = EXO[id], it = p.days.flatMap(d => d.items).find(i => i.ex === id), since = [`${tr(e.n)} ne monte plus depuis ${wk} semaines.`, `${tr(e.n)} has not gone up for ${wk} weeks.`], mark = () => { p.tried[id] = { d: today, n: (x ? x.n : 0) + 1 }; };
      if (isLoaded(e) && e.u === 'r' && !x) {
        const heavyNow = it.lo >= 6, lo = heavyNow ? Math.max(4, it.lo - 2) : it.lo + 4, hi = heavyNow ? Math.max(lo + 2, it.hi - 3) : it.hi + 5;
        add('reps:' + id, true, [`${EXO[id].n[0]} : ${lo} à ${hi} reps`, `${EXO[id].n[1]}: ${lo} to ${hi} reps`], [since[0] + (heavyNow ? ' On passe à des séries plus lourdes et plus courtes.' : ' On allège pour des séries plus longues.'), since[1] + (heavyNow ? ' Moving to heavier, shorter sets.' : ' Going lighter for longer sets.')], () => { each(id, i => Object.assign({}, i, { lo, hi, rest: Math.max(45, i.rest + (heavyNow ? 30 : -30)) })); mark(); });
      } else {
        const y = (!isLoaded(e) && [harder(e)].find(z => z && !p.days.some(d => d.items.some(i => i.ex === z.id)))) || variation(id, p.days.filter(d => d.items.some(i => i.ex === id)).flatMap(d => d.items.map(i => i.ex)).concat([...fresh])); if (!y || fresh.has(y.id)) return; fresh.add(y.id);
        add('swap:' + id, true, [`${y.n[0]} à la place de ${e.n[0].toLowerCase()}`, `${y.n[1]} instead of ${e.n[1].toLowerCase()}`], [since[0] + ' Un autre geste pour le même muscle relance la progression.', since[1] + ' Another move for the same muscle gets progress going again.'], () => { each(id, i => prescribe(y, i.sets)); mark(); });
      }
    });
    /* muscle sous sa dose utile : une série de plus, une fois toutes les deux semaines */
    if (r.state === 'go' && weeks >= 3 && !(p.setAt > addDays(today, -13))) {
      const vol = {}; p.days.forEach(d => Object.entries(loadOf(d.items.map(i => ({ id: i.ex, sets: Array(i.sets) })))).forEach(([m, n]) => { vol[m] = (vol[m] || 0) + n; }));
      const m = p.muscles.filter(k => MUSCLE[k] && (vol[k] || 0) < targetOf(k) * 0.75 && !Object.keys(S.pain).some(z => ZONES[z].m.includes(k))).sort((a, b) => (targetOf(b) - (vol[b] || 0)) - (targetOf(a) - (vol[a] || 0)));
      for (const k of m) { const spot = p.days.map(d => ({ d, i: d.items.find(i => i.sets < 5 && !EXO[i.ex].k && EXO[i.ex].p.includes(k)), t: estimate(d.items) })).filter(x => x.i && x.t + x.i.rest / 60 + 1 <= S.prof.min + 8).sort((a, b) => a.t - b.t)[0]; if (!spot) continue;
        add('set:' + k, true, [`Une série de plus : ${spot.i && EXO[spot.i.ex].n[0].toLowerCase()}`, `One more set: ${EXO[spot.i.ex].n[1].toLowerCase()}`], [`${MUSCLE[k].n[0]} : ${Math.round(vol[k] || 0)} séries prévues par semaine pour ${targetOf(k)} utiles, et tu récupères bien.`, `${MUSCLE[k].n[1]}: ${Math.round(vol[k] || 0)} sets planned a week for ${targetOf(k)} useful ones, and you recover well.`], () => { spot.d.items = spot.d.items.map(i => i === spot.i ? Object.assign({}, i, { sets: i.sets + 1 }) : i); p.setAt = today; }); break; }
    }
  }
  habits(add); return out;
}
/* Jours réellement tenus sur 4 semaines pleines : on propose un calendrier qui te ressemble */
function habits(add) {
  const p = S.plan, end = monday(iso()), from = addDays(end, -28), gym = inOrder().filter(s => !s.cardio), first = gym.length && gym[0].date; if (!first || first > addDays(from, 3) || p.daysAt > from) return;
  const by = Array(7).fill(0), seen = new Set(); gym.forEach(s => { if (s.date >= from && s.date < end && !seen.has(s.date)) { seen.add(s.date); by[weekday(s.date)]++; } });
  const rests = Object.keys(S.rests).filter(d => d >= from && d < end).length, days = S.prof.days, per = seen.size / 4, n = days.length, off = WEEK.filter(d => !days.includes(d)), busy = off.slice().sort((a, b) => by[b] - by[a])[0], dead = days.slice().sort((a, b) => by[a] - by[b])[0], nm = (d, k) => DAYS[d][k];
  const set = (l, change) => () => { checkStreak(); S.prof.days = l; p.daysAt = iso(); if (change) renew(); };
  if (busy !== undefined && by[busy] >= 3 && by[dead] <= 1) add(`move:${dead}${busy}`, false, [`${nm(busy, 0)[0].toUpperCase() + nm(busy, 0).slice(1)} au lieu de ${nm(dead, 0)}`, `${nm(busy, 1)} instead of ${nm(dead, 1)}`], [`Sur 4 semaines, tu es venu ${by[busy]} fois le ${nm(busy, 0)} et ${by[dead]} fois le ${nm(dead, 0)}. Autant que ta série suive.`, `Over 4 weeks you came ${by[busy]} times on ${nm(busy, 1)} and ${by[dead]} on ${nm(dead, 1)}. Your streak should follow.`], set(days.filter(d => d !== dead).concat(busy)));
  else if (n > 1 && per + rests / 4 <= n - 0.9) add('less:' + n, false, [`${n - 1} séance${n > 2 ? 's' : ''} par semaine`, `${n - 1} session${n > 2 ? 's' : ''} a week`], [`Tu en tiens ${kg(per)} sur ${n} prévues. Un programme tenu fait plus progresser qu’un programme chargé : on retire le ${nm(dead, 0)}.`, `You keep ${kg(per)} of ${n} planned. A programme you keep beats a packed one: we drop ${nm(dead, 1)}.`], set(days.filter(d => d !== dead), true));
  else if (n < 6 && per >= n + 0.75 && busy !== undefined && recovery().score >= 72) add('more:' + n, false, [`${n + 1} séances par semaine`, `${n + 1} sessions a week`], [`Tu viens déjà ${kg(per)} fois par semaine et tu récupères bien. On ajoute le ${nm(busy, 0)} et on répartit mieux le travail.`, `You already come ${kg(per)} times a week and recover well. We add ${nm(busy, 1)} and spread the work better.`], set(days.concat(busy), true));
}
/* reconstruit les séances en gardant les exercices de base qui progressent ; next : passe au bloc suivant */
function renew({ next = false } = {}) {
  const p = S.plan, ids = [...new Set(p.days.flatMap(d => d.items.map(i => i.o || i.ex)))], keep = new Set(ids.filter(id => !stalled(id) && (!next || EXO[id].comp))), avoid = new Set(ids.filter(id => !keep.has(id)));
  buildPlan(p.muscles, { keep, avoid, next });
}
const snapshot = () => { const { prev, log, ...p } = S.plan; return JSON.parse(JSON.stringify({ p, days: S.prof.days, light: S.light })); };
/* applique une liste d'évolutions d'un seul geste, annulable d'un seul geste */
function applyEvos(list) {
  if (!list.length) return []; const before = snapshot(), log = S.plan.log || []; list.forEach(x => x.go());
  S.plan.prev = before; S.plan.log = [...list.map(x => ({ d: iso(), n: x.n })), ...log].slice(0, 12); S.plan.undo = list.length; save(); return list;
}
function undoEvolve() {
  const x = S.plan && S.plan.prev; if (!x) return; const log = S.plan.log.slice(S.plan.undo || 1), gone = S.plan.log.slice(0, S.plan.undo || 1), idx = S.plan.idx;
  /* les mêmes évolutions ne reviennent pas avant 3 semaines */
  S.plan = Object.assign(x.p, { log }); S.plan.idx = Math.min(idx, S.plan.days.length - 1); S.prof.days = x.days; S.light = x.light; evolutions().forEach(e => { if (gone.some(g => g.n[0] === e.n[0])) S.skip[e.id] = addDays(iso(), 21); }); refit(); save();
}
/* après une séance, en mode automatique : deux réglages d'exercice au plus, une fois par semaine */
function autoEvolve() { const p = S.plan; if (!p || !S.prof.auto || p.autoAt > addDays(iso(), -6)) return []; const l = evolutions().filter(x => x.small).slice(0, 2); if (!l.length) return []; applyEvos(l); S.plan.autoAt = iso(); save(); return l; }
const pending = () => evolutions().filter(x => !x.small || !S.prof.auto);
