/* Cardio : course, marche, vélo, fractionné. Charge, forme du cœur, allures et plan de la semaine placé autour de la musculation.
   Aucun affichage ici. Les formules (Daniels, Tanaka) donnent des estimations, pas une mesure médicale.
   Une séance cardio est rangée avec les autres dans S.sessions, sans exercice, avec le champ cardio :
     { k activité, ty type, s secondes, m mètres (0 si inconnu), e effort de 1 à 10, hr pouls moyen, sp secondes par km, laps, tm et ts : test } */
'use strict';
const Cardio = (() => {
  /* gps : la distance peut se mesurer dehors ; hit : chocs au sol ; vmax : vitesse au-delà de laquelle un point GPS est faux (m/s)
     mv : animation en marche, à allure normale, à fond ; w : fatigue par muscle, en séries par unité de charge */
  const KINDS = {
    run:   { n: ['Course', 'Run'], gps: 1, hit: 1, vmax: 9, mv: ['stroll', 'jog', 'sprint'], w: { calves: 0.55, quads: 0.45, hamstrings: 0.35, glutes: 0.3, abs: 0.1 } },
    walk:  { n: ['Marche', 'Walk'], gps: 1, vmax: 4, mv: ['stroll', 'stroll', 'stroll'], w: { calves: 0.35, quads: 0.2, glutes: 0.2 } },
    bike:  { n: ['Vélo', 'Bike'], gps: 1, vmax: 25, mv: ['cycle', 'cycle', 'cycle'], w: { quads: 0.5, glutes: 0.35, hamstrings: 0.25, calves: 0.2 } },
    row:   { n: ['Rameur', 'Rowing'], w: { lats: 0.4, quads: 0.35, lowerback: 0.3, hamstrings: 0.25, biceps: 0.2 } },
    ellip: { n: ['Elliptique', 'Elliptical'], w: { quads: 0.35, glutes: 0.3, hamstrings: 0.25, calves: 0.15 } },
    swim:  { n: ['Natation', 'Swim'], w: { lats: 0.45, shoulders: 0.4, triceps: 0.2, abs: 0.2 } },
    rope:  { n: ['Corde à sauter', 'Jump rope'], hit: 1, mv: ['jumprope', 'jumprope', 'jumprope'], w: { calves: 0.6, quads: 0.3, shoulders: 0.15 } },
    other: { n: ['Autre', 'Other'], w: { quads: 0.2, calves: 0.2, glutes: 0.15 } }
  };
  /* e : effort supposé quand il n'est pas noté */
  const TYPES = {
    free:  { n: ['Libre', 'Free'], e: 5, d: ['Sans consigne, à ton envie.', 'No instructions, as you like.'] },
    easy:  { n: ['Footing facile', 'Easy run'], o: ['Séance facile', 'Easy session'], e: 4, d: ['Tu dois pouvoir parler en phrases. C’est l’allure qui construit le cœur.', 'You should be able to talk in sentences. This is the pace that builds your heart.'] },
    long:  { n: ['Sortie longue', 'Long run'], o: ['Séance longue', 'Long session'], e: 5, d: ['Même allure facile, plus longtemps. Elle apprend au corps à durer.', 'Same easy pace, for longer. It teaches your body to last.'] },
    tempo: { n: ['Allure soutenue', 'Tempo'], e: 7, d: ['Rapide mais tenable : quelques mots, pas plus.', 'Fast but sustainable: a few words, no more.'] },
    int:   { n: ['Fractionné', 'Intervals'], e: 8, d: ['Des efforts courts et vifs, coupés de récupérations. C’est ce qui fait monter la VO2max.', 'Short, sharp efforts with recoveries. This is what raises your VO2max.'] },
    rw:    { n: ['Marche et course', 'Run and walk'], e: 5, d: ['Tu cours un peu, tu marches un peu. Les tendons s’habituent en douceur.', 'Run a little, walk a little. Your tendons adapt gently.'] },
    test:  { n: ['Test cardio, 6 min', 'Cardio test, 6 min'], e: 10, d: ['Parcours la plus grande distance possible en 6 minutes, à allure régulière.', 'Cover as much distance as you can in 6 minutes, at an even pace.'] }
  };
  /* temps d'une séance ; z : allure conseillée, i : hauteur dans le graphique */
  const PHASES = {
    warm:  { n: ['Échauffement', 'Warm-up'], z: 'easy', i: 0.4, a: 1 }, easy: { n: ['Allure facile', 'Easy pace'], z: 'easy', i: 0.5, a: 1 }, cool: { n: ['Retour au calme', 'Cool-down'], z: 'easy', i: 0.32, a: 1 },
    slow:  { n: ['Récupère', 'Recover'], i: 0.24, a: 0 }, walk: { n: ['Marche', 'Walk'], i: 0.2, a: 0 }, jog: { n: ['Cours', 'Run'], z: 'easy', i: 0.6, a: 1 },
    tempo: { n: ['Soutenu', 'Tempo'], z: 'tempo', i: 0.78, a: 1 }, fast: { n: ['Vite', 'Fast'], z: 'fast', i: 1, a: 2 }, test: { n: ['À fond, régulier', 'All out, even pace'], i: 1, a: 2 }
  };
  const TALK = { easy: ['Tu peux parler en phrases.', 'You can talk in sentences.'], tempo: ['Tu peux dire quelques mots.', 'You can say a few words.'], fast: ['Plus qu’un mot à la fois.', 'One word at a time.'] };
  /* cap : minutes par semaine à ne pas dépasser ; long : durée maximale d'une sortie ; m : distance visée */
  const AIMS = {
    support: { n: ['Soutenir ma muscu', 'Support my lifting'], d: ['Court et doux : plus de souffle entre les séries, sans freiner la prise de muscle', 'Short and gentle: more breath between sets, without slowing muscle gain'], cap: 90, long: 40, days: 2 },
    health:  { n: ['Souffle et santé', 'Fitness and health'], d: ['Vers 150 minutes par semaine, le repère de l’OMS', 'Towards 150 minutes a week, the WHO guideline'], cap: 170, long: 60, days: 3 },
    k5:      { n: ['Courir 5 km', 'Run 5 km'], d: ['Sans s’arrêter, puis plus vite', 'Without stopping, then faster'], cap: 160, long: 60, m: 5000, days: 3 },
    k10:     { n: ['Courir 10 km', 'Run 10 km'], d: ['Plus de volume et une sortie longue', 'More volume and a long run'], cap: 240, long: 95, m: 10000, days: 3 },
    half:    { n: ['Semi-marathon', 'Half marathon'], d: ['Pour qui court déjà 10 km', 'If you already run 10 km'], cap: 330, long: 125, m: 21097, days: 4 }
  };
  const CAN = [['Moins de 5 min', 'Under 5 min'], ['15 min', '15 min'], ['30 min', '30 min'], ['1 h ou plus', '1 h or more']];
  const blank = () => ({ on: false, aim: 'health', k: 'run', can: 1, days: [], at: null, age: 0, rest: 0, auto: true, week: null, live: null });
  const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d), num = (v, lo, hi) => { v = +v || 0; return v >= lo && v <= hi ? v : 0; };
  /* complète une ancienne sauvegarde ; une activité inconnue devient « autre » au lieu d'être perdue */
  function adopt(c) {
    const o = Object.assign(blank(), c && typeof c === 'object' ? c : {}); if (!AIMS[o.aim]) o.aim = 'health'; if (!KINDS[o.k]) o.k = 'run'; o.can = [0, 1, 2, 3].includes(+o.can) ? +o.can : 1; o.days = (Array.isArray(o.days) ? o.days : []).map(Number).filter(n => n >= 0 && n < 7);
    if (!isDay(o.at)) o.at = null; o.on = !!o.on && !!o.days.length && !!o.at; o.age = num(o.age, 8, 100); o.rest = num(o.rest, 30, 110); o.auto = o.auto !== false;
    const w = o.week; o.week = w && isDay(w.d) && Array.isArray(w.slots) && w.slots.every(x => x && isDay(x.d) && TYPES[x.ty] && known(x.phases)) ? w : null;
    const l = o.live; o.live = l && KINDS[l.k] && TYPES[l.ty] && l.t0 > 0 && (!l.phases || known(l.phases)) ? l : null; return o;
  }
  const known = l => Array.isArray(l) && l.length > 0 && l.every(p => p && PHASES[p.k] && p.s > 0);
  function clean(c) { return Object.assign({}, c, { k: KINDS[c.k] ? c.k : 'other', ty: TYPES[c.ty] ? c.ty : 'free', s: Math.max(0, +c.s || 0), m: Math.max(0, +c.m || 0), e: num(c.e, 1, 10), hr: num(c.hr, 40, 230), sp: (Array.isArray(c.sp) ? c.sp : []).map(Number).filter(v => v > 0) }); }

  /* ---------- Séances ---------- */
  const all = () => inOrder().filter(s => s.cardio), effortOf = c => c.e || TYPES[c.ty].e;
  /* charge : minutes pondérées par l'effort ; 1 unité vaut à peu près une série de musculation */
  const units = s => s.cardio ? s.cardio.s / 60 * effortOf(s.cardio) / 22 : 0;
  const fatigue = s => { const u = units(s); return u ? Object.fromEntries(Object.entries(KINDS[s.cardio.k].w).map(([m, k]) => [m, k * u])) : {}; };
  const hard = s => !!s.cardio && effortOf(s.cardio) >= 7 && s.cardio.s >= 600;
  const minutesIn = (from, to) => all().reduce((n, s) => s.date >= from && s.date <= to ? n + s.cardio.s / 60 : n, 0);
  const onDay = d => S.sessions.some(s => s.cardio && s.date === d);
  const runs = () => all().filter(s => s.cardio.k === 'run');
  /* par semaine, semaines vides comprises : minutes ou kilomètres */
  function weekly(f, weeks = 12) { const l = all(), now = monday(iso()), out = []; if (!l.length) return out; let w = monday(l[0].date); const lo = addDays(now, -7 * (weeks - 1)); if (w < lo) w = lo; for (; w <= now; w = addDays(w, 7)) { const end = addDays(w, 6); out.push({ d: w, v: l.reduce((n, s) => s.date >= w && s.date <= end ? n + f(s.cardio) : n, 0), now: w === now }); } return out; }

  /* ---------- Forme du cœur ---------- */
  /* coût en oxygène d'une vitesse (m/min), et part de la VO2max tenable pendant t minutes : Daniels et Gilbert */
  const cost = v => -4.6 + 0.182258 * v + 0.000104 * v * v, share = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  const fromRace = (m, s) => cost(m / (s / 60)) / share(s / 60);
  const speedAt = x => (-0.182258 + Math.sqrt(0.182258 * 0.182258 + 4 * 0.000104 * (x + 4.6))) / (2 * 0.000104);
  /* secondes pour courir m mètres avec cette VO2max */
  function raceTime(v, m) { let a = 60, b = 36000; for (let i = 0; i < 50; i++) { const x = (a + b) / 2; if (fromRace(m, x) > v) a = x; else b = x; } return (a + b) / 2; }
  const pulseMax = () => S.cardio.age ? Math.round(208 - 0.7 * S.cardio.age) : 0;
  const PART = [[1, 0.5], [2, 0.58], [4, 0.68], [6, 0.8], [8, 0.9], [10, 1]];
  const partOf = e => { for (let i = 1; i < PART.length; i++) if (e <= PART[i][0]) { const [a, x] = PART[i - 1], [b, y] = PART[i]; return x + (y - x) * (e - a) / (b - a); } return 1; };
  /* ce qu'une course dit de la VO2max, et la confiance qu'on peut y mettre */
  function sample(c) {
    if (c.k !== 'run' || !c.s) return null; if (c.ty === 'test') return c.tm > 400 ? { v: fromRace(c.tm, c.ts || 360), w: 2 } : null;
    if (c.m < 1500 || c.s < 480 || c.ty === 'int' || c.ty === 'rw') return null; const e = effortOf(c); if (!c.e && !c.hr) return null;
    if (e >= 9.5) return { v: fromRace(c.m, c.s), w: 1 };
    let f = partOf(e); const top = pulseMax(), low = S.cardio.rest || 62; if (c.hr && top && c.hr > low + 20) f = (f + Math.max(0.45, Math.min(1, (c.hr - low) / (top - low)))) / 2;
    return { v: cost(c.m / (c.s / 60)) / f, w: e >= 8 ? 0.4 : e >= 6 ? 0.2 : 0.12 };
  }
  let memo = { key: '' };
  /* VO2max estimée : { v, at, list [{ d, v }], sure } ; null sans mesure. Une sortie facile la bouge peu, un test beaucoup */
  function fitness() {
    const key = [S.sessions.length, iso(), S.cardio.age, S.cardio.rest, S.sessions.reduce((a, s) => s.cardio ? (a + s.at % 99991 + s.cardio.m + s.cardio.e) % 1e9 : a, 0)].join(); if (memo.key === key) return memo.v;
    let v = 0, W = 0, at = 0; const list = [];
    all().forEach(s => { const x = sample(s.cardio); if (!x || !(x.v > 12 && x.v < 90)) return; W *= Math.pow(0.985, Math.max(0, (s.at - at) / DAY)); const k = W ? x.w / (W + x.w) : 1; v += k * (x.v - v); W = Math.min(1.5, W + x.w); at = s.at; const l = list[list.length - 1]; if (l && l.d === s.date) l.v = v; else list.push({ d: s.date, v }); });
    let o = null; if (v) { const last = all().pop(), idle = (+clock() - last.at) / DAY - 10, cut = idle > 0 ? 1 - Math.min(0.14, idle * 0.0025) : 1; o = { v: v * cut, peak: v, list, idle: idle > 0, sure: list.length >= 4 || runs().some(s => s.cardio.ty === 'test' && s.at > +clock() - 60 * DAY) }; }
    memo = { key, v: o }; return o;
  }
  /* sans mesure : un départ prudent d'après ce que la personne sait tenir */
  const level = () => { const f = fitness(); return f ? f.v : [27, 32, 37, 44][S.cardio.can] * (S.prof.sex === 'f' ? 0.92 : 1); };
  /* secondes par km : facile [lent, rapide], soutenu, rapide */
  const paces = () => { const v = level(), p = x => 60000 / speedAt(v * x); return { easy: [p(0.62), p(0.73)], tempo: [p(0.84), p(0.88)], fast: [p(0.94), p(1)] }; };
  const topSpeed = () => speedAt(level()) * 0.06;                     /* VMA, en km/h */
  /* minutes par semaine sur 28 jours, l'intense compte double comme dans les repères de l'OMS */
  function habit() { const l = all(); if (!l.length) return 0; const from = +clock() - 28 * DAY, span = Math.max(7, Math.min(28, (+clock() - l[0].at) / DAY + 1)); return l.reduce((n, s) => s.at >= from ? n + s.cardio.s / 60 * (effortOf(s.cardio) >= 7 ? 2 : effortOf(s.cardio) >= 3 ? 1 : 0.6) : n, 0) / span * 7; }
  /* note sur 100 : surtout la VO2max comparée à une personne entraînée, puis la régularité */
  function score() {
    const f = fitness(), h = habit(); if (!f && !h) return null; const top = (S.prof.sex === 'm' ? 55 : S.prof.sex === 'f' ? 48 : 51) - Math.max(0, S.cardio.age - 30) * 0.3, steady = Math.min(1, h / 150);
    return Math.max(0, Math.min(1, f ? 0.65 * Math.max(0, Math.min(1, (f.v - 20) / (top - 20))) + 0.35 * steady : 0.5 * steady));
  }

  /* ---------- Records ---------- */
  const DIST = { k5: [5000, ['5 km', '5 km']], k10: [10000, ['10 km', '10 km']], k21: [21097, ['Semi-marathon', 'Half marathon']] };
  /* temps sur une distance : allure moyenne d'une course au moins aussi longue */
  function bests(l = runs()) {
    const o = {}; l.forEach(({ cardio: c, date }) => {
      if (c.m && (!o.far || c.m > o.far.v)) o.far = { v: c.m, d: date }; if (!o.time || c.s > o.time.v) o.time = { v: c.s, d: date };
      c.sp.forEach(v => { if (!o.k1 || v < o.k1.v) o.k1 = { v, d: date }; });
      Object.entries(DIST).forEach(([k, [m]]) => { if (c.m >= m * 0.995) { const v = c.s * Math.min(1, m / c.m); if (!o[k] || v < o[k].v) o[k] = { v, d: date }; } });
    }); return o;
  }

  /* ---------- Séances types ---------- */
  const P = (k, s) => ({ k, s: Math.round(s) }), rep = (n, a, b) => Array.from({ length: n }, (_, i) => i < n - 1 || b.last ? [a, b] : [a]).flat();
  const lenOf = l => l.reduce((n, p) => n + p.s, 0), label = s => s < 60 || s % 60 === 30 && s < 120 ? `${s} s` : `${kg(s / 60)} min`;
  const pair = (fr, en) => [fr, en];
  function intervals(n, a, b, warm = 10, cool = 5) { return { ty: 'int', n: pair(`Fractionné ${n} × ${label(a)}`, `Intervals ${n} × ${label(a)}`), phases: [...(warm ? [P('warm', warm * 60)] : []), ...rep(n, P('fast', a), P('slow', b)), ...(cool ? [P('cool', cool * 60)] : [])] }; }
  const INT = [[30, 30, 20], [60, 60, 12], [120, 90, 8], [180, 120, 6], [240, 150, 5]];
  /* marche et course : minutes de course, de marche, répétitions ; un palier toutes les deux séances réussies */
  const RW = [[1, 1.5, 8], [2, 1.5, 6], [3, 1.5, 5], [5, 2, 4], [8, 2, 3], [12, 2, 2]];
  const rwStep = (before = '9') => { const l = all().filter(s => s.cardio.ty === 'rw' && s.date < before); return (S.cardio.can === 0 ? 0 : 3) + Math.floor(l.filter(s => effortOf(s.cardio) <= 7).length / 2); };
  const learning = before => S.cardio.k === 'run' && S.cardio.can < 2 && rwStep(before) < RW.length;
  const named = ty => S.cardio.k === 'run' || !TYPES[ty].o ? TYPES[ty].n : TYPES[ty].o;
  /* séance d'un type donné, de min minutes ; turn fait varier le format d'une semaine à l'autre */
  function make(ty, min, turn = 0, before) {
    if (ty === 'rw') { const [a, b, n] = RW[Math.min(RW.length - 1, rwStep(before))]; return { ty, n: pair(`Course ${n} × ${kg(a)} min`, `Run ${n} × ${kg(a)} min`), phases: [P('walk', 300), ...rep(n, P('jog', a * 60), P('walk', b * 60)), P('cool', 180)] }; }
    if (ty === 'int') { const warm = min >= 35 ? 10 : 8, room = Math.max(8, min - warm - 5) * 60, l = ['support', 'health'].includes(S.cardio.aim) || level() < 34 ? INT.slice(0, 3) : INT, [a, b, most] = l[turn % l.length]; return intervals(Math.max(4, Math.min(most, Math.floor((room + b) / (a + b)))), a, b, warm, 5); }
    if (ty === 'tempo') { const room = Math.max(8, min - 15), n = room >= 19 ? 2 : 1, a = Math.min(n > 1 ? 15 : 16, Math.floor((room - (n - 1) * 3) / n)); return { ty, n: pair(`Soutenu ${n > 1 ? n + ' × ' : ''}${a} min`, `Tempo ${n > 1 ? n + ' × ' : ''}${a} min`), phases: [P('warm', 600), ...rep(n, P('tempo', a * 60), P('slow', 180)), P('cool', 300)] }; }
    if (ty === 'test') return { ty, n: TYPES.test.n, phases: [P('warm', 480), P('test', 360), P('cool', 300)] };
    return { ty, n: named(ty), phases: [P('easy', min * 60)] };
  }
  /* version douce : facile, et 40 % plus courte */
  const softer = x => ({ ...x, ty: x.ty === 'rw' ? 'rw' : 'easy', ...(x.ty === 'rw' ? {} : { n: named('easy'), phases: [P('easy', Math.max(15, Math.round(lenOf(x.phases) * 0.6 / 300) * 5) * 60)] }), soft: 1 });

  /* ---------- Plan : une semaine à la fois, jamais plus de 10 % de plus que ce qui a été tenu ---------- */
  const step5 = v => Math.max(15, Math.round(v / 5) * 5);
  const baseOf = () => { const c = S.cardio; return Math.min(AIMS[c.aim].cap, [24, 28, 32, 45][c.can] * c.days.length); };
  const indexOf = mon => Math.round((+day(mon) - +day(monday(S.cardio.at))) / DAY / 7), lightWeek = i => i > 0 && i % 4 === 3;
  function target(mon) {
    const c = S.cardio, cap = AIMS[c.aim].cap, base = baseOf(), now = monday(iso()), i = indexOf(mon);
    if (mon > now) { let v = target(now) / (lightWeek(indexOf(now)) ? 0.7 : 1); for (let w = addDays(now, 7); w <= mon; w = addDays(w, 7)) if (!lightWeek(indexOf(w))) v *= 1.08; return Math.min(cap, v) * (lightWeek(i) ? 0.7 : 1); }
    /* semaines pleines déjà faites depuis le début du plan : la moyenne des deux meilleures sur trois */
    const past = []; for (let k = 1; k <= 3; k++) { const w = addDays(mon, -7 * k); if (w < monday(c.at)) break; past.push(minutesIn(w, addDays(w, 6))); }
    let v = base; if (past.length > 1 || (past.length && c.at <= addDays(mon, -7) && weekday(c.at) === 1)) { const b = past.sort((a, z) => z - a).slice(0, 2), ref = b.reduce((a, z) => a + z, 0) / b.length; v = Math.max(base * 0.7, ref * 1.1); }
    return Math.min(cap, v) * (lightWeek(i) || (S.light && S.light >= mon) ? 0.7 : 1);
  }
  const legSets = d => d ? d.items.reduce((n, i) => n + (!EXO[i.ex].k && EXO[i.ex].p.some(m => MUSCLE[m].side === 'legs') ? i.sets : 0), 0) : 0, legDay = d => legSets(d) >= 5;
  const liftedOn = d => S.sessions.some(s => s.date === d && lifted(s)), legsOn = d => S.sessions.some(s => s.date === d && Object.entries(loadOf(s.ex)).some(([m, n]) => MUSCLE[m].side === 'legs' && n >= 4));
  /* séance de musculation prévue chaque jour de la semaine, d'après l'ordre du programme */
  function lifts(mon) {
    const p = S.plan, today = iso(), out = Array(7).fill(null); if (!p) return out; let i = p.idx;
    for (let d = today; d <= addDays(mon, 6); d = addDays(d, 1)) { if (!isSlot(d) || (d === today && liftedOn(d))) continue; if (d >= mon) out[(weekday(d) + 6) % 7] = p.days[i % p.days.length]; i++; } return out;
  }
  const tough = ty => ty === 'int' || ty === 'tempo' || ty === 'test';
  /* gêne d'une séance ce jour-là : jambes la veille, le jour même ou le lendemain, deux séances dures qui se suivent */
  function cost1(ty, j, L) { const a = L[(j + 6) % 7], b = L[j], c = L[(j + 1) % 7]; return tough(ty) ? (b ? 1 : 0) + (legDay(b) ? 4 : 0) + (legDay(a) ? 3 : 0) + (legDay(c) ? 2 : 0) : ty === 'long' ? (b ? 1.5 : 0) + (legDay(b) ? 3 : 0) + (legDay(a) ? 1.5 : 0) + (legDay(c) ? 2 : 0) - (j > 4 ? 0.6 : 0) : legDay(b) ? 0.4 : 0; }
  const perms = l => l.length < 2 ? [l] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map(r => [x, ...r]));
  function place(types, js, L) { let best = null, bs = 1e9; const seen = new Set(); perms(types.map((_, i) => i)).forEach(o => { const k = o.map(i => types[i]).join(); if (seen.has(k)) return; seen.add(k); let s = 0; js.forEach((j, q) => { const ty = types[o[q]], nx = q + 1 < js.length && js[q + 1] === j + 1 ? types[o[q + 1]] : null; s += cost1(ty, j, L) + (nx && (tough(ty) || ty === 'long') && (tough(nx) || nx === 'long') ? 2.5 : 0); }); if (s < bs) { bs = s; best = o; } }); return best; }
  const signature = () => { const c = S.cardio; return [c.aim, c.k, c.can, c.days.join(''), S.light || '', Object.keys(S.pain).length ? 'p' : ''].join('/'); };
  function compose(mon) {
    const c = S.cardio, n = Math.min(5, c.days.length), i = indexOf(mon), T = target(mon), light = lightWeek(i) || !!(S.light && S.light >= mon), A = AIMS[c.aim], js = c.days.map(d => (d + 6) % 7).sort((a, b) => a - b);
    const count = all().filter(s => s.date < mon).length, done = all().filter(s => s.cardio.ty === 'int' && s.date < mon).length, ready = !learning(mon) && (c.can >= 2 || count >= 6) && !light && !Object.keys(S.pain).some(z => SHOCK.includes(z));
    let types; if (learning(mon)) types = Array(n).fill('rw');
    else { const q = !ready ? 'easy' : i % 2 && ['k5', 'k10', 'half'].includes(c.aim) ? 'tempo' : 'int'; types = n === 1 ? [i % 2 && ready ? q : 'long'] : n === 2 ? [q, 'long'] : n === 3 ? ['easy', q, 'long'] : n === 4 ? ['easy', q, 'easy', 'long'] : ['easy', q, 'easy', ready && T > 200 ? (q === 'int' ? 'tempo' : 'int') : 'easy', 'long']; if (c.aim === 'support') types = types.map(x => x === 'long' ? 'easy' : x); }
    while (types.length < js.length) types.push('easy');
    const big = types.includes('long') ? Math.min(A.long, T * [1, 1, 0.56, 0.42, 0.36, 0.3][Math.min(5, types.length)]) : 0, rest = (T - big) / Math.max(1, types.length - (big ? 1 : 0));
    const order = place(types, js, lifts(mon)), slots = js.map((j, q) => { const ty = types[order[q]], min = step5(ty === 'long' ? big : tough(ty) ? Math.min(55, Math.max(25, rest)) : Math.min(A.long, rest)); return { d: addDays(mon, j), ...make(ty, min, done + (ty === 'tempo' ? i : 0), mon) }; });
    return { d: mon, sig: signature(), i, light, slots: slots.filter(s => s.d >= c.at) };
  }
  /* semaine affichée : celle en cours est gardée telle quelle, une séance faite ne rebat pas les cartes */
  function week(mon = monday(iso())) {
    if (!S.cardio.on) return null; const now = monday(iso()), c = S.cardio; let w;
    if (mon === now) { if (!c.week || c.week.d !== now || c.week.sig !== signature()) c.week = compose(now); w = c.week; } else if (mon > now) w = compose(mon); else return null;
    const slots = w.slots.map(s => ({ ...s, done: null })), l = all().filter(s => s.date >= mon && s.date <= addDays(mon, 6)), left = [];
    l.forEach(s => { const x = slots.find(y => !y.done && y.d === s.date); if (x) x.done = s; else left.push(s); }); left.forEach(s => { const x = slots.find(y => !y.done && y.ty === s.cardio.ty) || slots.find(y => !y.done); if (x) x.done = s; });
    const today = iso(); slots.forEach(s => { s.min = Math.round(lenOf(s.phases) / 60); s.missed = !s.done && s.d < today; }); return { ...w, slots, min: slots.reduce((n, s) => n + s.min, 0) };
  }
  const todaySlot = () => { const w = week(); return w && !onDay(iso()) ? w.slots.find(s => s.d === iso() && !s.done) || null : null; };
  const nextSlotC = () => { const w = week(); if (!w) return null; const t0 = iso(); return w.slots.find(s => !s.done && s.d >= t0 && !(s.d === t0 && onDay(t0))) || week(addDays(w.d, 7)).slots[0] || null; };
  const slotOn = d => { const w = week(monday(d)); return w && w.slots.find(s => s.d === d) || null; };
  /* jours conseillés : loin des jambes, espacés, un le week-end */
  function bestDays(n) {
    const L = lifts(addDays(monday(iso()), 7)); let best = [], bs = 1e9;
    for (let b = 1; b < 128; b++) { const js = [0, 1, 2, 3, 4, 5, 6].filter(j => b >> j & 1); if (js.length !== n) continue; let s = 0; js.forEach((j, q) => { s += (L[j] ? 1.6 : 0) + (legDay(L[j]) ? 1 : 0) + (legDay(L[(j + 6) % 7]) ? 0.5 : 0) + (js.includes((j + 1) % 7) ? 1.2 : 0) - (j > 4 ? 0.3 : 0); }); if (s < bs - 1e-9) { bs = s; best = js; } }
    return best.map(j => (j + 1) % 7);
  }
  /* pour la feuille de route : ce qui a été fait ou ce qui est prévu une semaine donnée */
  function outlook(mon) {
    const end = addDays(mon, 6), now = monday(iso()), l = all().filter(s => s.date >= mon && s.date <= end), done = { n: l.length, min: Math.round(l.reduce((a, s) => a + s.cardio.s / 60, 0)) };
    if (!S.cardio.on || mon < now) return { done, plan: 0, min: 0 }; if (mon === now) { const w = week(); return { done, plan: w.slots.length, min: w.min, light: w.light }; }
    return { done, plan: S.cardio.days.length, min: Math.round(target(mon) / 5) * 5, light: lightWeek(indexOf(mon)) };
  }
  /* zones où courir ferait mal : on propose une activité sans choc */
  const sore = () => Object.keys(S.pain).filter(z => SHOCK.includes(z));
  /* ce que la musculation et la récupération disent de cette séance, aujourd'hui */
  function advice(x, d = iso()) {
    const out = [], add = (hot, fr, en) => out.push({ hot, txt: t(fr, en) }), y = addDays(d, -1), lift = lifts(monday(d))[(weekday(d) + 6) % 7], next = lifts(monday(addDays(d, 1)))[(weekday(addDays(d, 1)) + 6) % 7], h = tough(x.ty) || x.ty === 'long', prev = all().filter(s => hard(s) && +clock() - s.at < 1.9 * DAY).pop();
    if (legsOn(y) && h) add(1, 'Tu as travaillé les jambes hier : fais plutôt la version douce, et garde l’effort pour un autre jour.', 'You trained legs yesterday: do the gentle version, and save the effort for another day.');
    else if (legsOn(y)) add(0, 'Jambes hier : rester très facile aide à récupérer.', 'Legs yesterday: keeping it very easy helps you recover.');
    if (tough(x.ty) && prev) add(1, 'Ta dernière séance intense date de moins de 48 h. Deux de suite fatiguent plus qu’elles n’entraînent.', 'Your last hard session was less than 48 h ago. Two in a row tire you more than they train you.');
    if (legsOn(d) && h) add(1, 'Jambes déjà travaillées aujourd’hui : reste facile, ou reporte à un autre jour.', 'Legs already trained today: keep it easy, or move it to another day.');
    else if (liftedOn(d)) add(0, 'Muscu déjà faite aujourd’hui : c’est le bon ordre si ta priorité est le muscle.', 'Lifting already done today: that is the right order if muscle comes first.');
    else if (lift) add(0, `Séance « ${lift.n[0]} » prévue aujourd’hui aussi : muscu d’abord, et 6 h entre les deux si tu peux.`, `“${lift.n[1]}” is also planned today: lift first, with 6 h in between if you can.`);
    if (h && legDay(next)) add(0, 'Jambes prévues demain : garde un peu de marge.', 'Legs are planned tomorrow: keep a little in reserve.');
    return out;
  }

  /* ---------- Fin d'une séance cardio : même XP, même série, mêmes quêtes que la musculation ---------- */
  const xpOf = c => Math.round(Math.min(180, c.s / 60) * 3.5 * (0.7 + effortOf(c) * 0.075) * (c.k === 'walk' ? 0.6 : 1));
  const nameOf = c => c.n || (c.ty === 'free' || (c.k !== 'run' && c.ty === 'easy') ? KINDS[c.k].n : c.k === 'run' ? TYPES[c.ty].n : [0, 1].map(i => `${KINDS[c.k].n[i]}, ${(TYPES[c.ty].o || TYPES[c.ty].n)[i].toLowerCase()}`));
  function finish(c, { date = iso(), n, want = 0 } = {}) {
    c = clean(c); const today = iso(), out = { cardio: c, lines: [], prs: [], goals: [], next: [], contracts: [], badges: [], wins: [], from: S.xp, streakUp: false, shield: false, dur: Math.round(c.s), sets: 0 }, old = bests(), f0 = fitness(), before = questsDone();
    if (date >= addDays(today, -2)) countDay(out, date);
    const dist = c.m ? `, ${km(c.m)} km` : ''; out.lines.push([`${tr(KINDS[c.k].n)}, ${Math.round(c.s / 60)} min${dist}`, xpOf(c)]); if (want && c.s >= want * 0.85) out.lines.push([t('Séance prévue, faite en entier', 'Planned session, completed'), 40]);
    const rec = { date, at: date === today ? +clock() : +day(date) + 6 * 36e5, dur: Math.round(c.s), n: n || nameOf(c), ex: [], prs: [], cardio: c };
    let i = S.sessions.length; while (i && S.sessions[i - 1].at > rec.at) i--; S.sessions.splice(i, 0, rec); delete S.rests[date];
    if (c.k === 'run') { const b = bests(), T = { far: ['Plus longue distance', 'Longest distance'], time: ['Plus longue durée', 'Longest time'], k1: ['Meilleur kilomètre', 'Best kilometre'], k5: DIST.k5[1], k10: DIST.k10[1], k21: DIST.k21[1] }; Object.keys(T).forEach(k => { if (!b[k] || b[k].d !== date || (old[k] && b[k].v === old[k].v)) return; if (!old[k] && !['k5', 'k10', 'k21'].includes(k)) return; out.wins.push([old[k] ? t('Record : ', 'Record: ') + tr(T[k]).toLowerCase() : t('Première fois : ', 'First time: ') + tr(T[k]), k === 'far' ? `${km(b[k].v)} km` : clockText(b[k].v)]); }); rec.prs = out.wins.map((_, j) => 'cardio' + j); if (out.wins.length) out.lines.push([pl(out.wins.length, t('record', 'record'), t('records', 'records')), out.wins.length * 25]); }
    const f1 = fitness(); if (f1 && (!f0 || Math.abs(f1.v - f0.v) >= 0.3)) out.vo = { a: f0 && f0.v, b: f1.v };
    reward(out, rec, before); out.load = fatigue(rec); save(); return out;
  }
  const km = m => (m / 1000).toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: m < 1e5 ? 2 : 0, maximumFractionDigits: 2 });
  const clockText = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = n => String(n).padStart(2, '0'); return h ? `${h}:${z(m)}:${z(s % 60)}` : `${m}:${z(s % 60)}`; };
  /* allure par km à pied, vitesse pour le vélo */
  const paceText = (m, s, k = 'run') => !m || !s ? '' : k === 'bike' ? `${kg(m / s * 3.6)} km/h` : `${clockText(s / (m / 1000))} /km`;

  return { KINDS, TYPES, PHASES, TALK, AIMS, CAN, DIST, blank, adopt, clean, all, runs, units, fatigue, hard, effortOf, onDay, weekly, minutesIn, fitness, level, paces, topSpeed, pulseMax, habit, score, bests, raceTime, make, intervals, softer, lenOf, label, week, todaySlot, next: nextSlotC, slotOn, lifts, legDay, bestDays, outlook, advice, sore, tough, learning, finish, nameOf, km, clockText, paceText, liftedOn };
})();
