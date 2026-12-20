/* Séances spéciales (explosivité, étirements, sports) et test de départ. Aucun affichage ici.
   Les seuils sont des repères d'entraînement courants, pas un avis médical. */
'use strict';
const isPlyo = id => EXO[id].k === 'plyo';
const lastTest = () => S.tests[S.tests.length - 1] || null;
/* sauts : pas de gros impact avec un gabarit lourd, ou tant que le test a montré une gêne à la réception */
const jumpOk = e => e.k !== 'plyo' || e.imp < 2 || !(heavy() || (lastTest() && lastTest().jump === 0));
const fit = e => usable(e) && jumpOk(e) && !hurts(e.id);

/* ---------- Échauffement et retour au calme, selon les muscles de la séance ---------- */
const legsIn = ms => ms.some(m => MUSCLE[m].side === 'legs'), upIn = ms => ms.some(m => ['push', 'pull'].includes(MUSCLE[m].side));
const ofItems = items => [...new Set(items.flatMap(i => EXO[i.ex].p))];
function warmFor(ms) {
  const l = [...(upIn(ms) ? ['armcircle'] : []), 'catcow', ...(legsIn(ms) ? ['legswing', 'deepsquat'] : []), ...(upIn(ms) ? ['inchworm'] : []), 'greatest'];
  return l.filter(id => fit(EXO[id])).slice(0, 3).map(id => Object.assign(prescribe(EXO[id], 1), { aux: 'warm' }));
}
function coolFor(ms, n = 4) {
  const left = new Set(ms), out = [], pool = FLEX.filter(e => !e.dyn && fit(e)), stiff = stiffSpots();
  const worth = e => e.p.filter(m => left.has(m)).length * 2 + e.p.filter(m => ms.includes(m)).length * 0.3 + e.p.filter(m => stiff.includes(m)).length * 0.8;
  while (out.length < n && pool.length) { const b = pool.sort((x, y) => worth(y) - worth(x)).shift(); if (!worth(b)) break; out.push(b); b.p.forEach(m => left.delete(m)); }
  return out.map(e => Object.assign(prescribe(e, 1), { aux: 'cool' }));
}
/* la séance, entourée de ce que la personne a demandé */
const wrap = items => { const ms = ofItems(items.filter(i => !isFlex(i.ex))); return !ms.length || items.some(i => i.aux) ? items : [...(S.prof.warm ? warmFor(ms) : []), ...items, ...(S.prof.cool ? coolFor(ms) : [])]; };

/* ---------- Sports : ce que chacun demande le plus ---------- */
/* up : explosivité du haut du corps d'abord ; j : sauts conseillés, du plus utile au moins utile ; m : muscles à renforcer ; f : étirements */
const SPORTS = {
  run:    { n: ['Course à pied', 'Running'], j: ['bound', 'pogo', 'singlehop', 'highknees', 'squatjump'], m: ['calves', 'hamstrings', 'glutes', 'abs'], f: ['calfstretch', 'hipflex', 'hamstretch', 'figure4'] },
  team:   { n: ['Foot, hand, rugby', 'Football, handball, rugby'], j: ['skater', 'broadjump', 'lateralhop', 'bound', 'squatjump'], m: ['hamstrings', 'adductors', 'quads', 'glutes', 'abs'], f: ['hipflex', 'butterfly', 'hamstretch', 'calfstretch'] },
  jump:   { n: ['Basket, volley', 'Basketball, volleyball'], j: ['depthjump', 'boxjump', 'tuckjump', 'squatjump', 'snapdown'], m: ['quads', 'glutes', 'calves', 'shoulders', 'abs'], f: ['calfstretch', 'quadstretch', 'hipflex', 'shouldercross'] },
  racket: { n: ['Tennis, badminton, padel', 'Tennis, badminton, padel'], j: ['skater', 'medtwist', 'lateralhop', 'jumplunge', 'snapdown'], m: ['shoulders', 'obliques', 'glutes', 'adductors', 'lats'], f: ['shouldercross', 'chestdoor', 'wriststretch', 'figure4'] },
  fight:  { n: ['Combat, boxe', 'Combat sports, boxing'], j: ['plyopush', 'medtwist', 'burpee', 'incplyopush', 'mountain', 'squatjump'], m: ['shoulders', 'chest', 'obliques', 'abs', 'glutes'], f: ['lyingtwist', 'shouldercross', 'butterfly', 'neckstretch'], up: 1 },
  swim:   { n: ['Natation', 'Swimming'], j: ['medslam', 'squatjump', 'incplyopush', 'broadjump'], m: ['lats', 'shoulders', 'triceps', 'abs', 'glutes'], f: ['chestdoor', 'tristretch', 'childpose', 'quadstretch'], up: 1 },
  bike:   { n: ['Vélo', 'Cycling'], j: ['squatjump', 'jumplunge', 'boxjump', 'pogo'], m: ['quads', 'glutes', 'hamstrings', 'lowerback', 'abs'], f: ['hipflex', 'quadstretch', 'cobra', 'chestdoor'] },
  climb:  { n: ['Escalade', 'Climbing'], j: ['medslam', 'plyopush', 'incplyopush', 'squatjump'], m: ['lats', 'forearms', 'biceps', 'abs', 'traps'], f: ['wriststretch', 'tristretch', 'butterfly', 'childpose'], up: 1 },
  snow:   { n: ['Ski, snowboard', 'Skiing, snowboarding'], j: ['lateralhop', 'skater', 'snapdown', 'jumplunge', 'squatjump'], m: ['quads', 'glutes', 'adductors', 'abs', 'lowerback'], f: ['quadstretch', 'figure4', 'hamstretch', 'calfstretch'] },
  dance:  { n: ['Danse, gym', 'Dance, gymnastics'], j: ['pogo', 'tuckjump', 'squatjump', 'singlehop', 'snapdown'], m: ['calves', 'glutes', 'abs', 'adductors', 'shoulders'], f: ['butterfly', 'seatedfold', 'hipflex', 'cobra'] }
};
const sportOf = () => SPORTS[S.prof.sport] || null;
const jumpsFor = sp => sp.j.map(id => EXO[id]).filter(fit);
/* une séance qui rassemble tout : mobilité, explosivité quand on est frais, force, puis étirements */
function sportSession(key) {
  const sp = SPORTS[key], ms = sp.m, lifts = generate(ms, { min: Math.max(16, S.prof.min - 16) }).items.slice(0, 4);
  return [...warmFor(ms).slice(0, 2), ...jumpsFor(sp).slice(0, S.prof.lvl === 1 ? 1 : 2).map(e => prescribe(e, 3)), ...lifts, ...sp.f.filter(id => fit(EXO[id])).slice(0, 3).map(id => Object.assign(prescribe(EXO[id], 1), { aux: 'cool' }))];
}
/* programme : un exercice explosif en début de séance, deux fois par semaine au plus */
function addJumps(days) {
  const sp = sportOf(); if (!sp) return; const l = jumpsFor(sp); if (!l.length) return; let k = 0;
  days.forEach(d => {
    if (k >= 2 || !d.items.length || !(sp.up ? upIn(d.m) : legsIn(d.m))) return; d.items.unshift(prescribe(l[k % l.length], 3)); k++;
    while (d.items.length > 3 && estimate(wrap(d.items)) > S.prof.min + 5) d.items.pop();
  });
}

/* ---------- Séances toutes prêtes ---------- */
const lower = e => e.p.some(m => MUSCLE[m].side === 'legs'), stretch = (ids, n = 1) => ids.filter(id => fit(EXO[id])).map(id => prescribe(EXO[id], n));
/* le plus exigeant quand on est frais, sans répéter un muscle principal plus de deux fois ; un débutant apprend d'abord la réception */
function jumpSet(ok, n) {
  const seen = {}, top = S.prof.lvl === 1 ? 2 : 3, l = PLYO.filter(e => fit(e) && ok(e) && e.imp <= top).sort((a, b) => (b.eq.length > 0) - (a.eq.length > 0) || b.lvl - a.lvl || b.comp - a.comp), out = [];
  if (S.prof.lvl === 1 && ok(EXO.snapdown) && fit(EXO.snapdown)) out.push(EXO.snapdown);
  l.forEach(e => { if (out.length >= n || out.includes(e) || (seen[e.p[0]] || 0) >= 2) return; seen[e.p[0]] = (seen[e.p[0]] || 0) + 1; out.push(e); });
  return out.map(e => prescribe(e, S.prof.lvl === 1 ? 2 : 3));
}
/* pas d'exercice explosif possible : la séance n'est pas réduite à son échauffement */
const after = (ms, l) => l.length ? [...warmFor(ms), ...l] : [];
const ROUTINES = {
  jumps:  { g: 'plyo', n: ['Détente et jambes', 'Jumps and legs'], d: ['Sauts courts et intenses pour gagner en puissance.', 'Short, intense jumps to build power.'], f: () => after(['quads', 'calves'], jumpSet(lower, S.prof.lvl + 2)) },
  burst:  { g: 'plyo', n: ['Haut du corps explosif', 'Explosive upper body'], d: ['Pompes explosives et lancers.', 'Explosive push-ups and throws.'], f: () => after(['chest', 'lats'], jumpSet(e => !lower(e), S.prof.lvl + 2)) },
  quick:  { g: 'plyo', n: ['Appuis et vitesse', 'Footwork and speed'], d: ['Petits rebonds rapides, peu d’impact.', 'Quick light hops, low impact.'], f: () => after(['quads', 'calves'], ['pogo', 'lateralhop', 'highknees', 'mountain', 'jumprope'].filter(id => fit(EXO[id])).slice(0, S.prof.lvl + 2).map(id => prescribe(EXO[id], 3))) },
  body:   { g: 'flex', n: ['Étirements, corps entier', 'Full-body stretch'], d: ['De la nuque aux mollets.', 'From neck to calves.'], f: () => stretch(['neckstretch', 'shouldercross', 'chestdoor', 'sidebend', 'hipflex', 'hamstretch', 'figure4', 'calfstretch', 'childpose']) },
  legs:   { g: 'flex', n: ['Jambes et hanches', 'Legs and hips'], d: ['Après une course ou une séance jambes.', 'After a run or a leg session.'], f: () => stretch(['hipflex', 'quadstretch', 'hamstretch', 'calfstretch', 'butterfly', 'figure4', 'seatedfold']) },
  upper:  { g: 'flex', n: ['Haut du corps', 'Upper body'], d: ['Épaules, pectoraux, bras et dos.', 'Shoulders, chest, arms and back.'], f: () => stretch(['shouldercross', 'chestdoor', 'tristretch', 'wriststretch', 'sidebend', 'childpose', 'neckstretch']) },
  desk:   { g: 'flex', n: ['Dos et nuque, après le bureau', 'Back and neck, after the desk'], d: ['Pour défaire une journée assise.', 'To undo a day of sitting.'], f: () => stretch(['neckstretch', 'chestdoor', 'catcow', 'hipflex', 'lyingtwist', 'childpose']) },
  mobile: { g: 'flex', n: ['Mobilité', 'Mobility'], d: ['En mouvement, le matin ou avant l’effort.', 'Moving, in the morning or before training.'], f: () => stretch(['armcircle', 'catcow', 'legswing', 'greatest', 'deepsquat', 'inchworm'], 2) }
};
/* heures depuis la dernière séance de sauts : 48 h de repos entre deux */
const sinceJumps = () => { const s = inOrder().filter(x => x.ex.some(e => isPlyo(e.id) && EXO[e.id].imp > 0)).pop(); return s ? (+clock() - s.at) / 36e5 : 1e9; };

/* ---------- Test de départ ----------
   Chaque mesure est comparée à une personne entraînée de même sexe : 1 = niveau entraîné. */
const sexK = () => S.prof.sex === 'f' ? 0.55 : S.prof.sex === 'm' ? 1 : 0.78;
const curve = id => BODY[id][0] >= 1 ? 0.75 : 0.85;
/* l'écart entre les sexes est bien plus faible sur les jambes que sur les bras */
const topOf = id => BODY[id][1] * (EXO[id].u === 's' ? 1 : MUSCLE[EXO[id].p[0]].side === 'legs' ? (1 + sexK()) / 2 : sexK());
const ratioOf = (id, v) => Math.min(1.5, Math.pow(Math.max(0, v) / topOf(id), curve(id)));
const DOMAIN = { push: ['Poussée', 'Pushing'], pull: ['Tirage', 'Pulling'], legs: ['Jambes', 'Legs'], core: ['Gainage', 'Core'], jump: ['Explosivité', 'Power'], flex: ['Souplesse', 'Flexibility'] };
/* notes du test, sur 1 ; absente si l'épreuve a été passée */
function testScore(x) {
  const o = {}; if (!x) return o;
  if (x.push >= 0) o.push = ratioOf(x.pushId, x.push);
  if (x.pull >= 0) o.pull = ratioOf('pullup', x.pull);
  if (x.legs >= 0) o.legs = ratioOf('squat', x.legs);
  if (x.core >= 0) o.core = ratioOf('plank', x.core);
  if (x.jump >= 0) o.jump = [0.2, 0.55, 0.9][x.jump];
  const f = [...(x.fold >= 0 ? [x.fold / 3] : []), ...(x.deep >= 0 ? [x.deep / 2] : [])]; if (f.length) o.flex = 0.15 + 0.85 * f.reduce((a, b) => a + b, 0) / f.length;
  return o;
}
const POWERS = ['push', 'pull', 'legs', 'core'];
const strengthOf = x => { const o = testScore(x), l = POWERS.filter(k => o[k] !== undefined).map(k => o[k]); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; };
/* niveau conseillé : jamais à plus d'un cran de l'expérience déclarée, car la technique compte autant que la force */
function testLevel(x, said) { const r = strengthOf(x); if (r === null) return said; const l = r < (said === 1 ? 0.65 : 0.45) ? 1 : r < 0.85 ? 2 : 3; return Math.max(1, said - 1, Math.min(3, said + 1, l)); }
/* domaine en retrait, s'il y en a un net */
function weakDomain(x = lastTest()) { const o = testScore(x), l = POWERS.filter(k => o[k] !== undefined).sort((a, b) => o[a] - o[b]); return l.length > 1 && o[l[l.length - 1]] - o[l[0]] >= 0.12 ? l[0] : null; }
/* muscles à soigner en premier, tant que les séances ne disent pas mieux */
const testFocus = () => { const k = weakDomain(); return k ? ALL.filter(m => MUSCLE[m].side === k) : []; };
function stiffSpots() { const x = lastTest(), out = []; if (!x) return out; if (x.fold >= 0 && x.fold < 2) out.push('hamstrings', 'lowerback'); if (x.deep >= 0 && x.deep < 2) out.push('calves', 'adductors'); return out; }
/* reps ou secondes de départ d'après le test, 0 si rien ne permet de les estimer */
function fromTest(e) {
  const x = lastTest(); if (!x || !BODY[e.id] || isLoaded(e)) return 0; const r = testScore(x)[MUSCLE[e.p[0]].side]; if (r === undefined) return 0;
  const top = topOf(e.id) * Math.pow(r, 1 / curve(e.id)); return e.u === 's' ? Math.max(10, Math.min(60, Math.round(top * 0.5 / 5) * 5)) : Math.max(3, Math.min(25, Math.round(top * 0.6)));
}
/* enregistre le test comme une vraie séance : muscles, XP et série en tiennent compte */
function finishTest(x) {
  const items = [[x.pushId, x.push], ['squat', x.legs], ['plank', x.core], ['pullup', x.pull]].filter(a => a[1] > 0).map(([ex, r]) => ({ ex, sets: 1, lo: r, hi: r, rest: 0, log: [{ w: 0, r, f: 1 }] }));
  S.tests.push(Object.assign({}, x, { d: iso() })); S.tests = S.tests.slice(-12); S.testing = null;
  if (!items.length) { save(); return null; }
  S.active = { n: ['Test', 'Test'], planIdx: null, start: x.t0 || +clock(), cur: 0, timer: null, test: 1, items }; return finishSession();
}
const testAge = () => lastTest() ? Math.round((+day(iso()) - +day(lastTest().d)) / DAY) : null;
