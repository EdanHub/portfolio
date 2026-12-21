/* Mouvements : squelette du corps 3D, poses de chaque exercice et matériel dessiné.
   Une pose place le bassin, le dos, puis les mains et les pieds ; coudes et genoux s'en déduisent.
   Repère : centimètres, y vers le haut, z vers l'avant, x > 0 à la gauche du personnage. Angles en degrés.
     p, r, s, n : position et rotation du bassin, flexion du dos [avant, rotation, côté], tête
     A : bras, F : jambes ; un seul objet vaut pour les deux côtés (en miroir), un tableau pour les distinguer
       a: [segment 1, segment 2]  directions ;  g: point du monde ;  o: décalage depuis l'épaule ou la hanche
       c: 1 = dans le repère du buste ;  e: vers où pointe le coude ou le genou ;  d: direction de la main
       f: [inclinaison, ouverture] du pied, ou 'leg' pour suivre le tibia ;  up: haussement d'épaule */
'use strict';
/* dx, kx : écart des épaules et des genoux par rapport à la carrure de référence, en cm ; hang : bras plus écartés au repos ; hand : taille de la main */
const Rig = ({ dx = 0, kx = 0, hang = 0, hand = 1 } = {}) => {
  /* ---------- Calcul ---------- */
  const RAD = Math.PI / 180, add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => mul(a, 1 / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], flip = (a, i) => i ? [-a[0], a[1], a[2]] : a;
  /* matrices 3 × 3 en colonnes */
  const app = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
  const mm = (a, b) => b.map(c => app(a, c)), tp = m => [0, 1, 2].map(i => [m[0][i], m[1][i], m[2][i]]), ID3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  function rot(x = 0, y = 0, z = 0) { const [a, b, c] = [x * RAD, y * RAD, z * RAD], C = Math.cos, S = Math.sin; return mm([[C(b), 0, -S(b)], [0, 1, 0], [S(b), 0, C(b)]], mm([[1, 0, 0], [0, C(a), S(a)], [0, -S(a), C(a)]], [[C(c), S(c), 0], [-S(c), C(c), 0], [0, 0, 1]])); }
  const frame = (axis, bend) => { const a = unit(axis); let b = sub(bend, mul(a, dot(a, bend))); if (len(b) < 1e-4) b = Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]); b = unit(b); return [a, b, cross(a, b)]; };
  /* plus petite rotation qui amène u sur v */
  function swing(u, v) { const c = dot(u, v), x = cross(u, v); if (c > 0.99999) return ID3; if (c < -0.9999) return rot(180); const k = 1 / (1 + c), [a, b, d] = x; return [[c + a * a * k, d + a * b * k, -b + a * d * k], [-d + a * b * k, c + b * b * k, a + b * d * k], [b + a * d * k, -a + b * d * k, c + d * d * k]]; }

  /* ---------- Squelette au repos ---------- */
  const PEL = [0, 93, -0.6], LUM = [0, 104, -1.5], CHE = [0, 118, -1.5], NEC = [0, 150, -1.2];
  const SH = [18.6 + dx, 143.5, -1.5], EL = [27.2 + dx, 117.5, -2.2], WR = [34.2 + dx, 93.5, 1.2], HA = [37.6 + dx, 80, 3], HIP = [9.2, 90, 0], KN = [10.8 + kx, 49.5, 0.8], AN = [11.6 + kx * 1.5, 9, -2];
  const ARM = { j: [SH, EL, WR], l: [len(sub(EL, SH)), len(sub(WR, EL))], bend: [0, 0, 1], grip: 7.5 }, LEG = { j: [HIP, KN, AN], l: [len(sub(KN, HIP)), len(sub(AN, KN))], bend: [0, 0, -1], grip: 0 };
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* creux du poing, depuis le poignet au repos (côté x > 0) : c'est là que se tient une poignée */
  const HD = unit(sub(HA, WR)), PN = unit(add([-1, 0, 0], mul(HD, HD[0]))), GRIP = add(mul(HD, 8.7 * hand), mul(PN, 2.4 * hand));

  /* attache chaque point de la surface aux os voisins : 4 os au plus, puis adoucissement de proche en proche */
  /* limb : pour chaque point, positif s'il est plus près du bras que du tronc */
  function bind(P, I, limb) {
    const n = P.length / 3; let W = new Float32Array(n * 16);
    const fd = unit(sub(WR, EL)), sd = unit(sub(AN, KN));
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], s = x >= 0 ? 0 : 1, p = [Math.abs(x), y, z], o = i * 16;
      const band = 0.7 + 2.3 * smooth(124, 138, y), arm = smooth(-band, band, limb[i]), rest = 1 - arm;
      const fa = smooth(-3.5, 3.5, dot(sub(p, EL), fd)), ha = smooth(-2.5, 2.5, dot(sub(p, WR), fd));
      W[o + 4 + s] = arm * (1 - fa); W[o + 6 + s] = arm * fa * (1 - ha); W[o + 8 + s] = arm * fa * ha;
      const leg = smooth(-7, 7, 88 - y + 0.5 * z + 0.2 * (p[0] - 9)), right = smooth(-1.5, 1.5, x), sh = smooth(-5, 5, dot(sub(p, KN), sd)), ft = smooth(13, 7, y);
      [right, 1 - right].forEach((k, q) => { const w = rest * leg * k; W[o + 10 + q] = w * (1 - sh); W[o + 12 + q] = w * sh * (1 - ft); W[o + 14 + q] = w * sh * ft; });
      const up = rest * (1 - leg), l = smooth(97, 110, y), c = smooth(109, 122, y), h = smooth(149, 157, y) * smooth(13, 8, p[0]);
      W[o] = up * (1 - l); W[o + 1] = up * l * (1 - c); W[o + 2] = up * c * (1 - h); W[o + 3] = up * c * h;
    }
    const deg = new Uint16Array(n); for (let k = 0; k < I.length; k++) deg[I[k]] += 2;
    for (let pass = 0; pass < 5; pass++) {
      const Q = new Float32Array(n * 16);
      for (let k = 0; k < I.length; k += 3) { const a = I[k] * 16, b = I[k + 1] * 16, c = I[k + 2] * 16; for (let j = 0; j < 16; j++) { const u = W[a + j], v = W[b + j], w = W[c + j]; Q[a + j] += v + w; Q[b + j] += u + w; Q[c + j] += u + v; } }
      for (let i = 0; i < n; i++) for (let j = 0; j < 16; j++) Q[i * 16 + j] = deg[i] ? (W[i * 16 + j] + Q[i * 16 + j] / deg[i]) / 2 : W[i * 16 + j];
      W = Q;
    }
    const B = new Float32Array(n * 4), K = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { let sum = 0; for (let q = 0; q < 4; q++) { let b = 0, v = -1; for (let j = 0; j < 16; j++) if (W[i * 16 + j] > v) { v = W[i * 16 + j]; b = j; } B[i * 4 + q] = b; K[i * 4 + q] = v; sum += v; W[i * 16 + b] = -2; } for (let q = 0; q < 4; q++) K[i * 4 + q] /= sum; }
    return { B, K };
  }

  /* ---------- Pose vers matrices ---------- */
  function limb(T, i, root, base, spec, R) {
    const j = T.j.map(v => flip(v, i)), [l1, l2] = T.l, rb = flip(T.bend, i), a0 = unit(sub(j[1], j[0])), f0 = unit(sub(j[2], j[1])), w = v => spec.c ? app(R, flip(v, i)) : flip(v, i);
    let u, f; const pole = spec.e ? unit(w(spec.e)) : mul(app(base, rb), -1);
    if (spec.a) { u = unit(w(spec.a[0])); f = unit(w(spec.a[1])); }
    else {
      let to = spec.g ? (spec.abs ? spec.g : flip(spec.g, i)) : add(root, w(spec.o)), L2 = l2 + T.grip; if (spec.d) { to = sub(to, mul(unit(w(spec.d)), T.grip)); L2 = l2; }
      const v = sub(to, root), d = Math.max(Math.abs(l1 - L2) + 0.5, Math.min(len(v), l1 + L2 - 0.05)), n = unit(v), h = (l1 * l1 - L2 * L2 + d * d) / (2 * d), q = Math.sqrt(Math.max(0, l1 * l1 - h * h)), side = unit(sub(pole, mul(n, dot(n, pole))));
      const el = add(root, add(mul(n, h), mul(side, q))); u = unit(sub(el, root)); f = unit(sub(add(root, mul(n, d)), el));
    }
    const mid = add(root, mul(u, l1)), end = add(mid, mul(f, l2)), soft = spec.e ? mul(pole, -0.2) : mul(app(swing(app(base, a0), u), app(base, rb)), 0.2), b = add(sub(f, mul(u, dot(u, f))), soft);
    const F1 = frame(u, b), F0 = frame(a0, rb), R1 = mm(F1, tp(F0)), R2 = mm(frame(f, cross(F1[2], f)), tp(frame(f0, cross(F0[2], f0))));
    return { R1, R2, mid, end, f, j };
  }
  function solve(pose) {
    const M = new Float32Array(256), J = { hand: [], foot: [], sh: [], el: [], knee: [] };
    const put = (b, R, at, from) => { const t = sub(at, app(R, from)), o = b * 16; for (let c = 0; c < 3; c++) { M[o + c * 4] = R[c][0]; M[o + c * 4 + 1] = R[c][1]; M[o + c * 4 + 2] = R[c][2]; } M[o + 12] = t[0]; M[o + 13] = t[1]; M[o + 14] = t[2]; M[o + 15] = 1; };
    const s = pose.s || [0, 0, 0], Rp = rot(...(pose.r || [])), lum = add(pose.p, app(Rp, sub(LUM, PEL))), Rl = mm(Rp, rot(...s.map(v => v * 0.45))), che = add(lum, app(Rl, sub(CHE, LUM))), Rc = mm(Rl, rot(...s.map(v => v * 0.55))), nec = add(che, app(Rc, sub(NEC, CHE))), Rh = mm(Rc, rot(pose.n || 0, pose.ny || 0, pose.nz || 0));
    put(0, Rp, pose.p, PEL); put(1, Rl, lum, LUM); put(2, Rc, che, CHE); put(3, Rh, nec, NEC); J.che = che; J.pel = pose.p; J.R = Rc; J.head = add(nec, app(Rh, [0, 18, 0]));
    for (let i = 0; i < 2; i++) {
      const A = Array.isArray(pose.A) ? pose.A[i] : pose.A, F = Array.isArray(pose.F) ? pose.F[i] : pose.F, sh0 = add(che, app(Rc, sub(flip(SH, i), CHE)));
      /* l'épaule monte avec le bras */
      let L = limb(ARM, i, sh0, Rc, A, Rc); const high = Math.max(0, dot(unit(sub(L.mid, sh0)), Rc[1])) * 5 + (A.up || 0), sh = add(sh0, app(Rc, flip([-high * 0.25, high, 0], i))); if (high > 0.01) L = limb(ARM, i, sh, Rc, A, Rc);
      let Rh2 = L.R2; const h0 = unit(app(L.R2, sub(flip(HA, i), flip(WR, i)))); let hd = L.f; if (A.d) { hd = unit(A.c ? app(Rc, flip(A.d, i)) : flip(A.d, i)); Rh2 = mm(swing(h0, hd), L.R2); }
      put(4 + i, L.R1, sh, L.j[0]); put(6 + i, L.R2, L.mid, L.j[1]); put(8 + i, Rh2, L.end, L.j[2]); J.sh[i] = sh; J.el[i] = L.mid; J.hand[i] = add(L.end, app(Rh2, flip(GRIP, i)));
      const hip = add(pose.p, app(Rp, sub(flip(HIP, i), PEL))), G = limb(LEG, i, hip, Rp, F, Rp), ff = F.f || [0, 8], Rf = ff === 'leg' ? G.R2 : rot(ff[0], i ? -ff[1] : ff[1]);
      put(10 + i, G.R1, hip, G.j[0]); put(12 + i, G.R2, G.mid, G.j[1]); put(14 + i, Rf, G.end, G.j[2]); J.foot[i] = G.end; J.knee[i] = G.mid;
    }
    return { M, J };
  }

  /* ---------- Matériel : cylindres, boîtes et boules. k = 1 : charge (ambre), 0 : support ---------- */
  const cyl = (a, b, r, k = 0) => ({ t: 0, a, b, r, k }), box = (c, size, pitch = 0, k = 0) => ({ t: 1, c, size, pitch, k }), ball = (c, r, k = 0) => ({ t: 2, c, r, k });
  const bell = (p, ax) => { const u = unit(ax), q = k => add(p, mul(u, k)); return [cyl(q(-6), q(6), 1.5), cyl(q(-12), q(-5.5), 5.4, 1), cyl(q(5.5), q(12), 5.4, 1)]; };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const G = {
    dbs: ax => J => [...bell(J.hand[0], ax), ...bell(J.hand[1], ax)], db1: ax => J => bell(J.hand[0], ax), dbMid: ax => J => bell(mul(add(J.hand[0], J.hand[1]), 0.5), ax),
    bar: (r = 15) => J => { const c = mul(add(J.hand[0], J.hand[1]), 0.5), q = x => [x, c[1], c[2]]; return [cyl(q(-82), q(82), 1.4), cyl(q(-72), q(-66), r, 1), cyl(q(66), q(72), r, 1)]; },
    kb: (both) => J => { const h = both ? mul(add(J.hand[0], J.hand[1]), 0.5) : J.hand[0], d = both === 'up' ? [0, -9, 0] : unit(sub(h, both ? mul(add(J.sh[0], J.sh[1]), 0.5) : J.sh[0])).map(v => v * 11); return [ball(add(h, d), 8.5, 1), cyl(add(h, [-5, 0, 0]), add(h, [5, 0, 0]), 1.4)]; },
    bench: (z0, z1, h = 45, w = 28) => () => [box([0, h - 3, (z0 + z1) / 2], [w, 6, Math.abs(z1 - z0)]), box([0, (h - 6) / 2, z0 + (z1 - z0) * 0.15], [w * 0.8, h - 6, 4]), box([0, (h - 6) / 2, z0 + (z1 - z0) * 0.85], [w * 0.8, h - 6, 4])],
    seat: (z = -2, h = 45, back = 0) => () => [box([0, h - 3, z], [34, 6, 34]), box([0, (h - 6) / 2, z], [8, h - 6, 8]), ...(back === null ? [] : [box([0, h + 34, z - 18 - Math.tan(-back * RAD) * -34], [30, 64, 5], back)])],
    highbar: (y = 210) => () => [cyl([-62, y, 0], [62, y, 0], 1.7), cyl([-62, 0, 0], [-62, y, 0], 1.7), cyl([62, 0, 0], [62, y, 0], 1.7)],
    cables: (...at) => J => J.hand.map((h, i) => cyl(at[i] || flip(at[0], i), h, 0.5, 1)).concat(at.map(a => ball(a, 3))), cable1: at => J => [cyl(at, mul(add(J.hand[0], J.hand[1]), 0.5), 0.5, 1), ball(at, 3), cyl(J.hand[0], J.hand[1], 1.2)],
    footBand: () => J => J.hand.map((h, i) => cyl(add(J.foot[i], [0, -6, 6]), h, 0.7, 1)), wall: z => () => [box([0, 85, z], [110, 170, 3])], block: (c, s) => () => [box(c, s)], floorBar: () => []
  };
  const both = (...f) => (J, t) => f.flatMap(g => g(J, t));

  /* ---------- Poses ---------- */
  const L = (a, b, t) => a + (b - a) * t, sag = (d, x = 0.06) => [x, -Math.cos(d * RAD), Math.sin(d * RAD)];   /* 0 : vers le bas, 90 : devant, 180 : en haut */
  const HANG = { a: [[0.2 + hang, -1, 0.02], [0.1 + hang * 0.6, -1, 0.12]] }, FEET = { g: [12 + kx * 1.4, 9, -2], e: [0.15, 0, 1], f: [0, 10] };
  const stand = o => Object.assign({ p: [0, 92.4, -0.6], r: [0, 0, 0], s: [0, 0, 0], n: 0, A: HANG, F: FEET }, o);
  const squat = (t, o = {}) => { const w = o.w || 14, out = o.out || 0.45, y = L(92, o.low || 50, t); return stand(Object.assign({ p: [0, y, L(-0.6, o.back || -21, t)], r: [L(0, o.lean ?? 27, t), 0, 0], s: [L(0, 8, t), 0, 0], n: L(0, -22, t), F: { g: [w, 9, -2], e: [out, 0, 1], f: [0, o.toe || 18] } }, o.up || {})); };
  const hinge = (t, o = {}) => stand(Object.assign({ p: [0, L(92, o.low || 84, t), L(-0.6, o.back || -25, t)], r: [L(0, o.lean || 60, t), 0, 0], s: [L(0, 6, t), 0, 0], n: L(0, -28, t) }, o.up || {}));
  const bent = o => Object.assign(hinge(1, { low: 82, lean: 62, back: -25 }), o);                              /* buste penché, immobile */
  const onBack = (y, z, feet, o) => Object.assign({ p: [0, y, z], r: [-90, 0, 0], s: [0, 0, 0], n: 6, F: { g: feet, e: [0.25, 1, 0.1], f: [0, 8] } }, o);
  const sit = (o, h = 45) => Object.assign({ p: [0, h + 11, -4], r: [0, 0, 0], s: [0, 0, 0], n: 0, A: HANG, F: { g: [15, 9, 42], e: [0.1, 1, 0.8], f: [0, 8] } }, o);
  /* corps droit entre les pieds et les épaules, face au sol ; a : inclinaison au-dessus de l'horizontale */
  const line = (ank, a, o) => { const q = 90 - a, u = [0, Math.cos(q * RAD), Math.sin(q * RAD)], f = [0, -Math.sin(q * RAD), Math.cos(q * RAD)]; return Object.assign({ p: add([0, ...ank], add(mul(u, 84), mul(f, 1.4))), r: [q, 0, 0], s: [0, 0, 0], n: -14, F: { g: [8, ...ank], e: mul(f, 1), f: [q, 2] } }, o); };
  const push = (t, o = {}) => { const fy = o.feet || 17, hy = o.hands || 3, top = hy + 51, low = hy + (o.deep || 17), a = Math.asin((L(top, low, t) - fy) / 134.5) / RAD, a0 = Math.asin((top - fy) / 134.5) / RAD, z = -78 + 134.5 * Math.cos(a0 * RAD) + (o.z || 0); return line([fy, -78], a, Object.assign({ A: { g: [o.w || 27, hy, z], d: [0, 0, 1], e: o.e || [0.8, 0.5, -1] } }, o.up || {})); };
  const lunge = (t, A, o = {}) => ({ p: [0, L(o.hi || 86, o.low || 52, t), L(0, o.back || -4, t)], r: [L(4, o.lean || 8, t), 0, 0], s: [0, 0, 0], n: 0, A, F: [{ g: [10, 9, 32], e: [0.1, 0.2, 1], f: [0, 4] }, { g: o.rear || [10, 17, -46], e: [0.1, -0.6, 1], f: o.rf || [48, 2] }] });
  const press = (t, o = {}) => ({ a: [[L(0.85, 0.22, t), L(-0.75, 1, t), L(0.35, 0.05, t)], [L(-0.12, -0.12, t), 1, 0.02]], c: o.c });
  const curl = (t, o = {}) => ({ a: [sag(L(-4, 14, t), 0.12), sag(L(8, 142, t), o.x ?? 0.08)] });
  const walk = t => { const w = t * 2 * Math.PI, leg = k => { const s = Math.sin(w + k * Math.PI), c = Math.cos(w + k * Math.PI); return { g: [8, 9 + Math.max(0, c) * 11 + Math.max(0, -s) * 4.5, s * 24], e: [0.05, 0, 1], f: [Math.max(0, -s) * 26, 4] }; }; return { p: [0, 89.5 + Math.abs(Math.sin(w)) * -2, 0], r: [3, Math.sin(w) * 4, 0], s: [0, -Math.sin(w) * 5, 0], n: 0, F: [leg(0), leg(1)] }; };
  const pull = (t, w, o = {}) => ({ p: [0, L(97, 136, t), L(0, -9, t)], r: [L(0, -8, t), 0, 0], s: [L(0, -10, t), 0, 0], n: L(0, 4, t), A: { g: [w, 208, 0], e: o.e || [1, -0.4, 0.1] }, F: { o: [1, -74, -20], e: [0.1, 0, 1], f: [40, 2] } });

  const TXT = {
    down: ['Descends', 'Lower'], push: ['Pousse', 'Push'], pull: ['Tire', 'Pull'], up: ['Monte', 'Lift'], back: ['Freine le retour', 'Control the return'], open: ['Ouvre', 'Open'], close: ['Referme', 'Close'], hold: ['Tiens', 'Hold'], walk: ['Marche', 'Walk'], turn: ['Tourne', 'Turn'], curl: ['Enroule', 'Curl up'], squeeze: ['Serre', 'Squeeze'], raise: ['Lève', 'Raise'], hop: ['Rebondis', 'Hop'],
    load: ['Prends ton élan', 'Load up'], jump: ['Saute', 'Jump'], land: ['Amortis', 'Absorb'], freeze: ['Fige-toi', 'Freeze'], throw: ['Lance', 'Throw'], slam: ['Claque', 'Slam'], run: ['Enchaîne', 'Keep going'], breathe: ['Respire, relâche', 'Breathe, let go'], swing: ['Balance', 'Swing'], round: ['Enroule', 'Round'], arch: ['Creuse', 'Arch'], reach: ['Avance', 'Walk out'], burst: ['Explose', 'Explode']
  };
  const NO = {
    push: ['Bassin qui s’affaisse, coudes grands ouverts.', 'Sagging hips, elbows flared wide.'], bench: ['Rebond sur la poitrine, fessiers décollés du banc.', 'Bouncing off the chest, hips leaving the bench.'], floor: ['Coudes qui tapent le sol, poignets cassés en arrière.', 'Elbows hitting the floor, wrists bent back.'], fly: ['Bras tendus à bloc ou descente trop basse.', 'Locked arms or going too deep.'], press: ['Dos qui se cambre pour finir la rep.', 'Arching the back to finish the rep.'], raise: ['Élan du buste, épaules qui montent aux oreilles.', 'Swinging the torso, shrugging up to the ears.'],
    pull: ['Balancier, descente lâchée.', 'Swinging, dropping on the way down.'], row: ['Dos rond, buste qui se relève à chaque rep.', 'Rounded back, torso rising on each rep.'], curl: ['Coudes qui avancent, dos qui balance.', 'Elbows drifting forward, swinging back.'], tri: ['Coudes qui s’écartent.', 'Elbows drifting apart.'], core: ['Tirer sur la nuque, bas du dos qui se creuse.', 'Pulling on the neck, lower back arching.'], plank: ['Bassin trop haut ou qui s’affaisse, souffle bloqué.', 'Hips too high or sagging, holding your breath.'], hinge: ['Dos rond, plier les genoux au lieu de reculer les hanches.', 'Rounded back, bending the knees instead of pushing the hips back.'], squat: ['Talons qui décollent, genoux qui rentrent.', 'Heels lifting, knees caving in.'], lunge: ['Genou avant qui rentre, pas trop court.', 'Front knee caving in, step too short.'], glute: ['Cambrer le bas du dos en haut.', 'Arching the lower back at the top.'], calf: ['Rebondir en bas, amplitude réduite.', 'Bouncing at the bottom, short range.'], carry: ['Épaules qui montent, buste qui penche.', 'Shoulders creeping up, torso leaning.'], machine: ['Verrouiller brutalement l’articulation.', 'Slamming the joint into lockout.'], ext: ['Monter trop haut et casser le bas du dos.', 'Coming up too high and crunching the lower back.'], rot: ['Tourner les bras sans le buste.', 'Turning the arms without the torso.'],
    jump: ['Genoux qui rentrent à la réception, atterrissage bruyant ou jambes raides.', 'Knees caving in on landing, loud or stiff-legged landings.'], bounce: ['Talons qui s’écrasent, genoux trop pliés.', 'Heels crashing down, knees bending too much.'], throw: ['Lancer avec les bras seuls, dos qui se cambre.', 'Throwing with the arms only, lower back arching.'], stretch: ['Forcer, donner des à-coups ou bloquer sa respiration.', 'Forcing it, bouncing or holding your breath.'], mobile: ['Aller trop vite ou chercher l’amplitude maximale dès le début.', 'Going too fast or chasing full range from the start.']
  };
  /* v : vue [angle, hauteur, cadrage] ; w : nom des 2 temps ; con : 1 si le premier temps est l'effort ; no : erreur courante ; f(t) : pose ; g : matériel ; loop : mouvement continu */
  const def = (v, w, con, no, f, g, o) => Object.assign({ v, w: w.map(k => TXT[k]), con, no: NO[no], f, g: g || (() => []) }, o);
  const SIDE = [1.15, 58, 1.12], LOW = [1.15, 42, 1.12], Q = [0.62, 88, 1], WIDE = [0.3, 92, 1], DP = ['down', 'push'], PB = ['pull', 'back'], UB = ['up', 'back'], UD = ['up', 'down'];
  const lying = (A, h = 45) => onBack(h + 10, 22, [20, 9, 62], { A }), benchG = G.bench(-48, 34), flat = t => ({ o: [L(19, 3, t), L(13, 58, t), L(17, 3, t)], e: [1, -1, 0.5] });
  const MOVES = {
    pushup: def(SIDE, DP, 0, 'push', t => push(t)), incpushup: def([1.15, 66, 1.05], DP, 0, 'push', t => push(t, { hands: 45 }), G.block([0, 21, 48], [70, 42, 22])), declinepush: def(SIDE, DP, 0, 'push', t => push(t, { feet: 50 }), G.block([0, 16, -84], [50, 32, 34])),
    diamond: def(SIDE, DP, 0, 'push', t => push(t, { w: 5, z: -6, e: [0.5, 0.3, -1] })), taps: def([0.85, 48, 1.1], ['raise', 'down'], 1, 'plank', t => { const b = push(0), k = Math.sin(t * Math.PI * 2), up = Math.max(0, k), up2 = Math.max(0, -k), z = b.A.g[2], arm = (q, s) => q > 0.01 ? { g: [L(27, -14, q), L(3, 46, q), L(z, z + 1, q)], d: [L(0, -1, q), L(0, 0.1, q), L(1, 0.2, q)], e: [1, -0.3, -0.4] } : b.A; b.A = [arm(up), arm(up2)]; b.r = [b.r[0], 0, k * 2]; b.F = Object.assign({}, b.F, { g: [17, 17, -78] }); return b; }, null, { loop: 3.2 }),
    plank: def(SIDE, ['hold'], 1, 'plank', t => line([17, -78], 6.6, { A: { a: [[0.1, -1, 0.05], [-0.1, -0.06, 1]] } }), null, { hold: 1 }),
    pike: def([1.15, 62, 1.15], DP, 0, 'push', t => ({ p: [0, L(88, 78, t), L(-18, -12, t)], r: [L(140, 146, t), 0, 0], s: [L(8, 0, t), 0, 0], n: L(-8, -20, t), A: { g: [26, 3, 44], d: [0, 0, 1], e: [0.9, 0.5, -0.6] }, F: { g: [9, 17, -62], e: [0, 0.2, 1], f: [40, 2] } })),
    dbbench: def(SIDE, DP, 0, 'bench', t => lying(flat(1 - t)), both(benchG, G.dbs(X))), barbench: def([1, 62, 1.02], DP, 0, 'bench', t => { const A = flat(1 - t); A.o[0] = L(12, 16, 1 - t); return lying(A); }, both(benchG, G.bar())),
    dbfloor: def(LOW, DP, 0, 'floor', t => onBack(10.5, 18, [14, 9, 66], { A: { a: [[L(0.1, 0.75, t), L(1, 0.02, t), L(0.02, 0.66, t)], [-0.05, 1, 0]] } }), G.dbs(X)),
    dbincline: def([1.15, 66, 1.08], DP, 0, 'bench', t => ({ p: [0, 57, 12], r: [-58, 0, 0], s: [0, 0, 0], n: 10, A: { o: [L(3, 19, t), L(58, 12, t), L(6, 17, t)], e: [1, -1, 0.1] }, F: { g: [20, 9, 54], e: [0.2, 1, 0.4], f: [0, 8] } }), both(() => [box([0, 44, 12], [30, 6, 30]), box([0, 70, -27], [28, 6, 66], 32), box([0, 20, -8], [22, 40, 5])], G.dbs(X))),
    dbfly: def([0.75, 62, 1.1], ['open', 'close'], 0, 'fly', t => { const a = L(8, 84, t); return lying({ a: [[Math.sin(a * RAD), Math.cos(a * RAD), 0.1], [Math.sin((a - 16) * RAD), Math.cos((a - 16) * RAD), 0.12]] }); }, both(benchG, G.dbs(Z))),
    skull: def(SIDE, DP, 0, 'tri', t => lying({ a: [[0, 1, L(-0.12, 0.1, t)], [-0.06, L(1, -0.36, t), L(-0.1, -0.93, t)]] }), both(benchG, G.bar(11))),
    cablefly: def(WIDE, ['close', 'open'], 1, 'fly', t => { const a = L(78, 6, t); return stand({ p: [0, 91, 2], r: [8, 0, 0], A: { a: [[Math.sin(a * RAD), L(-0.15, -0.35, t), Math.cos(a * RAD)], [Math.sin((a - 24) * RAD), L(-0.1, -0.25, t), Math.cos((a - 24) * RAD)]] }, F: [{ g: [9, 9, 16], e: [0.1, 0, 1] }, { g: [9, 11, -20], e: [0.1, 0, 1], f: [10, 6] }] }); }, G.cables([84, 150, -22])),
    bandpress: def(Q, ['push', 'back'], 1, 'press', t => stand({ A: { o: [L(10, 1, t), L(-10, -3, t), L(12, 57, t)], e: [1, -0.5, -0.3] }, F: [{ g: [10, 9, 14], e: [0.1, 0, 1] }, { g: [10, 10, -18], e: [0.1, 0, 1] }], p: [0, 90.5, 0] }), J => J.hand.map((h, i) => cyl(h, [i ? -12 : 12, 132, -14], 0.7, 1)).concat(cyl([12, 132, -14], [-12, 132, -14], 0.7, 1))),
    chestmachine: def(Q, ['push', 'back'], 1, 'machine', t => sit({ A: { o: [L(12, 4, t), L(-14, -10, t), L(14, 55, t)], e: [1, -0.5, -0.3] } }), both(G.seat(), J => J.hand.map((h, i) => cyl(add(h, [0, 8, 0]), add(h, [0, -8, 0]), 1.6, 1)))),

    dbpress: def(WIDE, ['push', 'down'], 1, 'press', t => stand({ A: press(t) }), G.dbs(X)), barpress: def([0.5, 98, 0.92], ['push', 'down'], 1, 'press', t => stand({ A: { o: [L(1, 2, t), L(-2, 58, t), L(15, 1, t)], e: [0.4, -1, 0.35] }, n: L(-6, 4, t) }), G.bar()), kbpress: def(WIDE, ['push', 'down'], 1, 'press', t => stand({ A: [press(t), { a: [[0.45, -1, 0], [-0.1, -1, 0.1]] }] }), J => [ball(add(J.hand[0], [5, -2, -7]), 8, 1), cyl(add(J.hand[0], [-4, 0, 0]), add(J.hand[0], [4, 0, 0]), 1.4)]),
    shouldermachine: def([0.5, 84, 1], ['push', 'down'], 1, 'machine', t => sit({ A: press(t) }), both(G.seat(), J => J.hand.map(h => cyl(add(h, [-7, 0, 0]), add(h, [7, 0, 0]), 1.6, 1)))),
    lateral: def([0.15, 92, 1], ['raise', 'down'], 1, 'raise', t => { const a = L(10, 86, t); return stand({ A: { a: [[Math.sin(a * RAD), -Math.cos(a * RAD), 0.14], [Math.sin((a - 8) * RAD), -Math.cos((a - 8) * RAD), 0.26]] } }); }, G.dbs(Z)), bandlateral: def([0.15, 92, 1], ['raise', 'down'], 1, 'raise', t => MOVES.lateral.f(t), G.footBand()),
    reardelt: def([0.7, 78, 1.08], ['open', 'close'], 1, 'raise', t => { const a = L(8, 84, t); return bent({ A: { a: [[Math.sin(a * RAD), -Math.cos(a * RAD), 0.1], [Math.sin((a - 14) * RAD), -Math.cos((a - 14) * RAD), 0.12]] } }); }, G.dbs(Z)),

    pullup: def([0.45, 118, 0.82], ['pull', 'down'], 1, 'pull', t => pull(t, 34), G.highbar()), chinup: def([0.6, 118, 0.82], ['pull', 'down'], 1, 'pull', t => pull(t, 17, { e: [0.2, -0.6, 1] }), G.highbar()), negpullup: def([0.45, 118, 0.82], ['down', 'up'], 0, 'pull', t => pull(1 - t, 34), G.highbar(), { slow: 1.7 }), deadhang: def([0.4, 112, 0.86], ['hold'], 1, 'pull', t => pull(0.02 + t * 0.02, 26), G.highbar(), { hold: 1 }),
    hangraise: def([0.95, 118, 0.84], ['raise', 'down'], 1, 'pull', t => Object.assign(pull(0.02, 26), { r: [L(0, -24, t), 0, 0], s: [L(0, 22, t), 0, 0], F: { a: [sag(L(6, 112, t)), sag(L(-8, 8, t))], f: [20, 2] } }), G.highbar()),
    tablerow: def([1.1, 58, 1.1], PB, 1, 'row', t => { const a = L(13, 27, t), q = -(90 - a), u = [0, Math.cos(q * RAD), Math.sin(q * RAD)]; return { p: add([0, 10, 74], mul(u, 84)), r: [q, 0, 0], s: [0, 0, 0], n: 8, A: { g: [25, 82, 74 - 134.5 * Math.cos(20 * RAD) + 8], e: [0.7, -1, 0.3] }, F: { g: [9, 10, 74], e: [0, 1, 0], f: [-40, 6] } }; }, () => [box([0, 85, -62], [96, 4, 38]), box([-44, 41, -74], [5, 82, 5]), box([44, 41, -74], [5, 82, 5])]),
    dbrow: def([1.05, 74, 1.08], PB, 1, 'row', t => bent({ r: [64, 0, 0], A: [{ a: [sag(L(4, -62, t), 0.12), [0, -1, L(0.04, 0.1, t)]] }, { g: [12, 46, 40], d: [0, -0.4, 1], e: [0.5, 0, -1] }] }), both(G.db1(Z), G.block([-12, 21, 48], [34, 42, 40]))), kbrow: def([1.05, 74, 1.08], PB, 1, 'row', t => MOVES.dbrow.f(t), both(G.kb(), G.block([-12, 21, 48], [34, 42, 40]))),
    barrow: def([0.95, 74, 1.04], PB, 1, 'row', t => bent({ A: { a: [sag(L(6, -58, t), L(0.06, 0.4, t)), [0, -1, L(0.02, 0.22, t)]] } }), G.bar()),
    pulldown: def([0.5, 92, 0.92], PB, 1, 'pull', t => sit({ r: [L(0, -10, t), 0, 0], A: { o: [L(20, 16, t), L(56, -2, t), L(8, 16, t)], e: [0.9, -0.6, -0.1] } }), both(G.seat(-2, 45, null), G.cable1([0, 205, 14]))),
    cablerow: def([1.05, 62, 1.1], PB, 1, 'row', t => ({ p: [0, 41, -24], r: [L(12, -4, t), 0, 0], s: [L(6, -4, t), 0, 0], n: 0, A: { o: [L(-8, -4, t), L(-18, -30, t), L(55, 16, t)], e: [0.5, -0.5, -1] }, F: { g: [11, 32, 48], e: [0.1, 1, 0.1], f: [-28, 6] } }), both(G.block([0, 15, -24], [34, 30, 40]), () => [box([0, 26, 64], [50, 44, 4], -20)], G.cable1([0, 62, 74]))),
    bandrow: def([1.05, 48, 1.16], PB, 1, 'row', t => ({ p: [0, 11, -32], r: [L(6, -4, t), 0, 0], s: [L(6, -2, t), 0, 0], n: 0, A: { o: [L(-6, -2, t), L(-24, -30, t), L(50, 14, t)], e: [0.5, -0.5, -1] }, F: { g: [9, 9, 44], e: [0.1, 1, 0.1], f: [-70, 6] } }), J => J.hand.map((h, i) => cyl(add(J.foot[i], [0, 6, 10]), h, 0.7, 1))),
    ytraise: def(LOW, UD, 1, 'ext', t => ({ p: [0, 11, -20], r: [90, 0, 0], s: [L(0, -14, t), 0, 0], n: L(0, -6, t), A: { a: [[0.5, L(0.02, 0.28, t), 1], [0.42, L(0, 0.3, t), 1]] }, F: { a: [[0.06, -0.02, -1], [0.02, 0, -1]], f: [160, 2] } })),
    dbshrug: def([0.35, 96, 1.05], UD, 1, 'raise', t => stand({ A: Object.assign({ up: L(0, 6.5, t) }, HANG) }), G.dbs(Z)), barshrug: def([0.45, 94, 1], UD, 1, 'raise', t => stand({ A: { a: [[0.02, -1, 0.2], [0.02, -1, 0.16]], up: L(0, 6.5, t) } }), G.bar()),
    facepull: def([0.75, 100, 1], PB, 1, 'raise', t => stand({ A: { o: [L(-10, 8, t), L(2, 14, t), L(56, 14, t)], e: [1, 0.35, -0.3] }, F: [{ g: [10, 9, 14], e: [0.1, 0, 1] }, { g: [10, 10, -16], e: [0.1, 0, 1] }] }), G.cables([4, 150, 92], [-4, 150, 92])),
    bandpull: def([0.45, 104, 1.06], ['open', 'close'], 1, 'raise', t => { const a = L(-8, 82, t), d = [Math.sin(a * RAD), 0.02, Math.cos(a * RAD)]; return stand({ A: { a: [d, d] } }); }, J => [cyl(J.hand[0], J.hand[1], 0.7, 1)]),

    dbcurl: def([0.6, 92, 1.02], UD, 1, 'curl', t => stand({ A: curl(t) }), G.dbs(X)), hammer: def([0.75, 92, 1.02], UD, 1, 'curl', t => stand({ A: curl(t) }), G.dbs(Z)), barcurl: def([0.7, 92, 0.98], UD, 1, 'curl', t => stand({ A: curl(t, { x: 0.02 }) }), G.bar(11)), cablecurl: def([0.85, 88, 1], UD, 1, 'curl', t => stand({ A: curl(t, { x: -0.16 }) }), G.cable1([0, 8, 46])), bandcurl: def([0.7, 92, 1.02], UD, 1, 'curl', t => stand({ A: curl(t) }), G.footBand()),
    towelcurl: def([0.85, 84, 1.05], UD, 1, 'curl', t => stand({ p: [-6, 92, -0.6], A: [{ a: [sag(L(0, 10, t), 0.02), sag(L(62, 112, t), -0.2)] }, HANG], F: [{ g: [12, L(40, 62, t), 30], e: [0.1, 0.8, 1], f: [10, 4] }, { g: [6, 9, -2], e: [0.1, 0, 1] }] }), J => [cyl(J.hand[0], add(J.foot[0], [0, -4, 8]), 1.1, 1)]),
    chairdip: def([1.15, 56, 1.15], DP, 0, 'tri', t => ({ p: [0, L(57, 34, t), L(13, 15, t)], r: [L(-4, -2, t), 0, 0], s: [0, 0, 0], n: 0, A: { g: [21, 46, -12], d: [0, -0.3, 1], e: [0.15, 0.3, -1] }, F: { g: [10, 9, 72], e: [0.1, 1, 0.2], f: [-18, 6] } }), G.block([0, 22, -24], [62, 44, 36])),
    dbextension: def([1, 104, 0.94], ['up', 'down'], 1, 'tri', t => stand({ A: { a: [[0.02, 1, 0.12], [-0.28, L(-0.55, 1, t), L(-0.85, -0.05, t)]] } }), G.dbMid(Y)), pushdown: def([0.85, 92, 1], ['push', 'back'], 1, 'tri', t => stand({ r: [6, 0, 0], A: { a: [sag(2, 0.02), sag(L(112, 8, t), -0.22)] } }), G.cable1([0, 196, 34])), bandtri: def([0.85, 92, 1], ['push', 'back'], 1, 'tri', t => MOVES.pushdown.f(t), G.cable1([0, 190, 30])),
    towelwring: def([0.55, 104, 1.15], ['turn'], 1, 'carry', t => { const k = Math.sin(t * Math.PI * 2); return stand({ A: [{ a: [sag(14, 0.15), [-0.42, 0.06 + 0.2 * k, 1]], d: [-0.5, 0.5 * k, 1] }, { a: [sag(14, 0.15), [-0.42, 0.06 - 0.2 * k, 1]], d: [-0.5, -0.5 * k, 1] }] }); }, J => [cyl(add(J.hand[0], [7, 0, 0]), add(J.hand[1], [-7, 0, 0]), 2.2, 1)], { loop: 2 }),
    wristcurl: def([0.95, 72, 1.12], UD, 1, 'curl', t => sit({ r: [22, 0, 0], s: [14, 0, 0], n: -8, A: { g: [13, 64, 47], e: [0.4, -0.6, -1], d: [0, L(-0.85, 0.75, t), 1] } }), both(G.seat(-2, 45, null), G.dbs(X))),
    farmer: def([0.75, 90, 1], ['walk'], 1, 'carry', t => Object.assign(walk(t), { A: { a: [[0.14, -1, 0], [0.1, -1, 0.04]] } }), G.dbs(Z), { loop: 1.7 }), kbfarmer: def([0.75, 90, 1], ['walk'], 1, 'carry', t => Object.assign(walk(t), { A: [{ a: [[0.14, -1, 0], [0.1, -1, 0.04]] }, { a: [[0.3, -1, 0], [0.2, -1, 0.3]] }] }), G.kb(), { loop: 1.7 }),

    crunch: def(LOW, ['curl', 'down'], 1, 'core', t => onBack(10.5, 18, [12, 9, 62], { s: [L(0, 50, t), 0, 0], n: L(4, 12, t), A: { a: [[1, 0.5, 0.3], [-0.75, 0.72, -0.1]], c: 1 } })), legraise: def(LOW, ['down', 'up'], 0, 'core', t => onBack(10.5, 10, [0, 0, 0], { A: { a: [[0.3, -0.06, 1], [0.1, -0.05, 1]] }, F: { a: [[0.03, L(1, 0.12, t), L(0.06, 1, t)], [0.02, L(1, 0.12, t), L(0.02, 1, t)]], f: 'leg' } })),
    cablecrunch: def([1.1, 62, 1.12], ['curl', 'back'], 1, 'core', t => ({ p: [0, 52, L(-8, -14, t)], r: [L(10, 24, t), 0, 0], s: [L(0, 62, t), 0, 0], n: L(0, 14, t), A: { a: [[0.35, 0.75, 0.7], [-0.45, 0.55, -0.35]], c: 1 }, F: { a: [[0.06, -1, L(0.02, 0.2, t)], [0, -0.04, -1]], f: [166, 2] } }), G.cable1([0, 190, 40])),
    sideplank: def([0.15, 50, 1.14], ['hold'], 1, 'plank', t => ({ p: [4, 41, 0], r: [0, 0, -70], s: [0, 0, 0], n: 0, A: [{ a: [[0.02, -1, 0], [0, -0.06, 1]] }, { a: [[0.35, 1, 0.05], [0.3, 1, 0]] }], F: [{ a: [[-0.95, -0.36, 0], [-0.95, -0.36, 0]], f: 'leg' }, { a: [[0.95, -0.32, 0], [0.95, -0.36, 0]], f: 'leg' }] }), null, { hold: 1 }),
    twist: def([0.7, 48, 1.2], ['turn'], 1, 'rot', t => { const k = Math.sin(t * Math.PI * 2); return { p: [0, 11, -14], r: [-30, 0, 0], s: [8, k * 42, 0], n: 10, A: { a: [[-0.2, -0.75, 0.75], [-0.75, -0.2, 0.95]], c: 1 }, F: { g: [10, 24, 42], e: [0.1, 1, 0.2], f: [-10, 6] } }; }, null, { loop: 2.8 }),
    bicycle: def([0.95, 44, 1.15], ['turn'], 1, 'core', t => { const k = Math.sin(t * Math.PI * 2), leg = q => ({ a: [[0.04, L(0.34, 1, q), L(1, -0.15, q)], [0, L(0.2, 0.05, q), 1]], f: 'leg' }); return onBack(10.5, 8, [0, 0, 0], { s: [40, -k * 30, 0], n: 8, A: { a: [[1, 0.5, 0.3], [-0.75, 0.72, -0.1]], c: 1 }, F: [leg((1 - k) / 2), leg((1 + k) / 2)] }); }, null, { loop: 2.6 }),
    woodchop: def([0.35, 92, 1], ['pull', 'back'], 1, 'rot', t => { const y = L(34, -34, t), x = L(42, -38, t); return stand({ p: [0, L(90, 82, t), -4], r: [L(0, 14, t), L(16, -14, t), 0], s: [L(0, 10, t), y, 0], F: { g: [20, 9, 0], e: [0.3, 0, 1], f: [0, 16] }, A: [{ g: [x, L(168, 64, t), L(38, 40, t)], abs: 1, e: [0.4, -1, 0] }, { g: [x - 3, L(168, 64, t), L(38, 40, t)], abs: 1, e: [0.4, -1, 0] }] }); }, J => [cyl([92, 196, 6], J.hand[0], 0.5, 1), ball([92, 196, 6], 3)]),

    superman: def(LOW, UD, 1, 'ext', t => ({ p: [0, 11, -6], r: [90, 0, 0], s: [L(0, -24, t), 0, 0], n: L(0, -6, t), A: { a: [[0.2, L(0.02, 0.34, t), 1], [0.12, L(0, 0.36, t), 1]] }, F: { a: [[0.08, L(-0.02, 0.22, t), -1], [0.02, L(0, 0.24, t), -1]], f: [160, 2] } })),
    birddog: def([1.1, 52, 1.1], ['raise', 'down'], 1, 'ext', t => ({ p: [0, 51, -20], r: [84, 0, 0], s: [0, 0, 0], n: -16, A: [{ g: [17, 3, 30], d: [0, 0, 1], e: [0.6, 0, -1] }, { g: [L(17, 21, t), L(3, 60, t), L(30, 88, t)], d: [0, L(0, 0.05, t), 1], e: [0.6, -0.5, -0.6] }], F: [{ a: [[0.04, L(-1, 0.04, t), L(0, -1, t)], [0, L(-0.04, 0.02, t), -1]], f: [166, 2] }, { a: [[0.04, -1, 0], [0, -0.04, -1]], f: [166, 2] }] })),
    deadlift: def([0.95, 76, 1], ['push', 'down'], 1, 'hinge', t => hinge(1 - t, { low: 62, lean: 52, back: -26, up: { A: { a: [[0.05, -1, L(-0.16, 0.2, t)], [0.02, -1, L(-0.16, 0.16, t)]] } } }), G.bar(20)), barrdl: def([0.95, 80, 1], ['down', 'push'], 0, 'hinge', t => hinge(t, { up: { A: { a: [[0.05, -1, L(0.2, -0.12, t)], [0.02, -1, L(0.16, -0.12, t)]] } } }), G.bar()), dbrdl: def([0.95, 80, 1.04], ['down', 'push'], 0, 'hinge', t => hinge(t, { up: { A: { a: [[0.02, -1, L(0.2, -0.12, t)], [0, -1, L(0.16, -0.12, t)]] } } }), G.dbs(X)),
    kbrdl: def([0.95, 76, 1.04], ['push', 'down'], 1, 'hinge', t => hinge(1 - t, { low: 68, lean: 56, back: -26, up: { A: { a: [[-0.3, -1, L(-0.2, 0.14, t)], [-0.28, -1, L(-0.2, 0.1, t)]] }, F: { g: [17, 9, -2], e: [0.35, 0, 1], f: [0, 18] } } }), G.kb(1)), swing: def([1.05, 88, 1], ['push', 'down'], 1, 'hinge', t => hinge(1 - t, { low: 78, lean: 56, back: -24, up: { A: { a: [[-0.28, L(-1, -0.12, t), L(-0.5, 1, t)], [-0.26, L(-1, -0.08, t), L(-0.62, 1, t)]] }, F: { g: [18, 9, -2], e: [0.35, 0, 1], f: [0, 18] } } }), G.kb(1), { fast: 1 }),
    singlehinge: def([1.05, 80, 1.04], ['down', 'up'], 0, 'hinge', t => ({ p: [-3, L(92, 85, t), L(0, -10, t)], r: [L(0, 76, t), 0, 0], s: [0, 0, 0], n: L(0, -22, t), A: { a: [[0.05, -1, 0.04], [0.02, -1, 0.06]] }, F: [{ a: [[0, -Math.cos(L(4, 80, t) * RAD), -Math.sin(L(4, 80, t) * RAD)], [0, -Math.cos(L(14, 88, t) * RAD), -Math.sin(L(14, 88, t) * RAD)]], f: 'leg' }, { g: [6, 9, -2], e: [0.05, 0, 1], f: [0, 4] }] })),
    backext: def([1.1, 70, 1.08], UD, 1, 'ext', t => { const a = L(138, 54, t); return { p: [0, 84, 2], r: [a, 0, 0], s: [L(14, 0, t), 0, 0], n: -8, A: { a: [[0.45, -0.75, 0.5], [-1, 0.35, 0.25]], c: 1 }, F: { a: [[0.04, -0.76, -0.65], [0, -0.76, -0.65]], f: [50, 4] } }; }, () => [box([0, 70, 14], [34, 8, 26], 40), box([0, 33, 8], [6, 66, 6]), cyl([-18, 24, -60], [18, 24, -60], 4), box([0, 3, -22], [40, 5, 96])]),

    squat: def([0.75, 78, 1.06], DP, 0, 'squat', t => squat(t, { up: { A: { a: [sag(L(6, 84, t), 0.08), sag(L(10, 92, t), -0.06)] } } })), goblet: def([0.75, 78, 1.06], DP, 0, 'squat', t => squat(t, { lean: 18, up: { A: { o: [-13, -15, 18], c: 1, e: [0.4, -1, 0.1] } } }), G.dbMid(Y)), kbgoblet: def([0.75, 78, 1.06], DP, 0, 'squat', t => squat(t, { lean: 18, up: { A: { o: [-12, -12, 18], c: 1, e: [0.4, -1, 0.1] } } }), G.kb('up')), barsquat: def([0.8, 84, 0.98], DP, 0, 'squat', t => squat(t, { lean: 32, up: { A: { o: [13, 4, -7], c: 1, e: [0.3, -1, -0.5] } } }), G.bar(20)),
    sumo: def([0.35, 78, 1.06], DP, 0, 'squat', t => squat(t, { w: 34, out: 1.3, toe: 42, lean: 14, low: 56, back: -10, up: { A: { o: [-14, -16, 18], c: 1, e: [0.4, -1, 0] } } })), dbsumo: def([0.35, 76, 1.06], DP, 0, 'squat', t => squat(t, { w: 34, out: 1.3, toe: 42, lean: 16, low: 60, back: -10, up: { A: { a: [[-0.28, -1, 0.14], [-0.28, -1, 0.1]] } } }), G.dbMid(Y)),
    wallsit: def([0.95, 70, 1.12], ['hold'], 1, 'squat', t => ({ p: [0, 52, -22], r: [0, 0, 0], s: [0, 0, 0], n: 0, A: { g: [13, 57, 8], e: [0.6, 0, -1], d: [0, -0.1, 1] }, F: { g: [13, 9, 19], e: [0.1, 0.5, 1], f: [0, 8] } }), G.wall(-34), { hold: 1 }),
    lunge: def([1, 74, 1.08], DP, 0, 'lunge', t => lunge(t, { a: [[0.5, -0.9, -0.1], [-0.8, -0.35, 0.5]] })), dblunge: def([1, 74, 1.08], DP, 0, 'lunge', t => lunge(t, HANG), G.dbs(Z)), bulgarian: def([1, 74, 1.08], DP, 0, 'lunge', t => lunge(t, { a: [[0.5, -0.9, -0.1], [-0.8, -0.35, 0.5]] }, { rear: [9, 50, -54], rf: [80, 2], hi: 84, low: 56, lean: 14, back: 0 }), G.block([0, 20, -62], [44, 40, 30])),
    sidelunge: def([0.15, 78, 1.04], DP, 0, 'lunge', t => ({ p: [L(0, 20, t), L(86, 56, t), L(-1, -20, t)], r: [L(0, 32, t), 0, 0], s: [L(0, 6, t), 0, 0], n: L(0, -18, t), A: { o: [-12, -14, 26], c: 1, e: [0.5, -1, 0] }, F: [{ g: [34, 9, 0], e: [0.35, 0, 1], f: [0, 14] }, { g: [44, 9, 0], e: [0, 0, 1], f: [0, 8] }] })),
    legpress: def([1.1, 60, 1.08], ['push', 'down'], 1, 'machine', t => ({ p: [0, 34, -26], r: [-48, 0, 0], s: [4, 0, 0], n: 14, A: { g: [22, 24, -18], e: [0.5, 0, -1] }, F: { g: [13, L(54, 82, t), L(18, 42, t)], e: [0.35, 0.4, -0.6], f: [-52, 8] } }), J => [box([0, 22, -24], [36, 8, 34]), box([0, 50, -60], [34, 78, 7], -48), box([0, J.foot[0][1] + 9, J.foot[0][2] + 8], [52, 44, 5], 38, 1)]),
    legext: def([1.05, 66, 1.14], UD, 1, 'machine', t => sit({ r: [-8, 0, 0], A: { g: [20, 46, -2], e: [0.5, 0, -1] }, F: { a: [[0.06, -0.04, 1], [0, L(-1, 0.02, t), L(-0.12, 1, t)]], f: 'leg' } }), both(G.seat(-2, 45, -8), J => [cyl(add(J.foot[0], [6, 6, 6]), add(J.foot[1], [-6, 6, 6]), 4.5, 1)])),
    legcurl: def([1.1, 56, 1.14], ['curl', 'back'], 1, 'machine', t => ({ p: [0, 57, -14], r: [90, 0, 0], s: [0, 0, 0], n: -10, A: { g: [20, 36, 46], e: [0.6, -0.4, 0.2] }, F: { a: [[0.05, -0.04, -1], [0, L(0.04, 1, t), L(-1, 0.1, t)]], f: 'leg' } }), both(G.bench(-46, 52, 47, 36), J => [cyl(add(J.foot[0], [6, 0, -7]), add(J.foot[1], [-6, 0, -7]), 4.5, 1)])),
    adductormach: def([0.35, 68, 1.16], ['close', 'open'], 1, 'machine', t => sit({ r: [-8, 0, 0], A: { g: [20, 46, -2], e: [0.5, 0, -1] }, F: { a: [[L(0.75, 0.05, t), -0.04, 1], [L(0.1, 0, t), -1, 0.02]], f: [0, L(34, 4, t)] } }), both(G.seat(-2, 45, -8), J => J.knee.map((k, i) => box(add(k, [i ? 7 : -7, 0, -6]), [4, 14, 16], 0, 1)))),

    bridge: def(LOW, UD, 1, 'glute', t => ({ p: [0, L(10.5, 34, t), 16], r: [L(-90, -114, t), 0, 0], s: [L(0, -4, t), 0, 0], n: L(6, 26, t), A: { g: [30, 5, 10], e: [1, 0, 0], d: [0, 0, 1] }, F: { g: [12, 9, 54], e: [0.1, 1, 0.1], f: [0, 8] } })),
    hipthrust: def([1.1, 50, 1.12], UD, 1, 'glute', t => ({ p: [0, L(24, 47, t), L(0, 8, t)], r: [L(-46, -90, t), 0, 0], s: [0, 0, 0], n: L(6, 18, t), A: { g: [24, L(38, 61, t), L(11, 11, t)], e: [1, 0.2, -0.4] }, F: { g: [14, 9, 48], e: [0.15, 1, 0.1], f: [0, 10] } }), both(G.block([0, 19, -44], [80, 38, 26]), G.bar(16))),
    slidecurl: def(LOW, ['curl', 'back'], 1, 'glute', t => ({ p: [0, L(27, 36, t), 10], r: [L(-104, -114, t), 0, 0], s: [0, 0, 0], n: 20, A: { g: [30, 5, 4], e: [1, 0, 0], d: [0, 0, 1] }, F: { g: [10, 10, L(88, 46, t)], e: [0.1, 1, 0], f: [L(-60, -20, t), 4] } }), J => J.foot.map(f => box([f[0], 1, f[2]], [12, 2, 18], 0, 1))),
    cablekick: def([1.1, 84, 1.02], ['push', 'back'], 1, 'glute', t => ({ p: [-4, 91, -4], r: [22, 0, 0], s: [0, 0, 0], n: -8, A: { g: [16, 116, 46], e: [0.6, -1, 0] }, F: [{ a: [sag(L(22, -34, t), 0), sag(L(4, -42, t), 0)], f: 'leg' }, { g: [6, 9, -2], e: [0.05, 0, 1], f: [0, 4] }] }), J => [cyl([0, 8, 66], J.foot[0], 0.5, 1), cyl([-30, 112, 48], [30, 112, 48], 1.6), cyl([-30, 0, 48], [-30, 112, 48], 1.6), cyl([30, 0, 48], [30, 112, 48], 1.6)]),

    calfraise: def([1, 84, 1.02], UD, 1, 'calf', t => calf(t, HANG), G.block([0, 4, 14], [50, 8, 20])), dbcalf: def([1, 84, 1.02], UD, 1, 'calf', t => calf(t, HANG), both(G.block([0, 4, 14], [50, 8, 20]), G.dbs(Z))), barcalf: def([0.9, 88, 0.98], UD, 1, 'calf', t => calf(t, { o: [13, 4, -7], c: 1, e: [0.3, -1, -0.5] }), both(G.block([0, 4, 14], [50, 8, 20]), G.bar())), calfmachine: def([0.9, 88, 1], UD, 1, 'calf', t => calf(t, { o: [4, 2, 16], c: 1, e: [0.5, -1, 0.2] }), both(G.block([0, 4, 14], [50, 8, 20]), J => J.sh.map(s => box(add(s, [0, 10, 2]), [13, 7, 26], 0, 1)))),
    jumprope: def([0.4, 92, 0.96], ['hop'], 1, 'calf', t => { const h = Math.max(0, Math.sin(t * Math.PI * 2)) * 8; return stand({ p: [0, 89 + h, 0], A: { a: [[0.32, -1, 0.05], [0.8, -0.45, 0.6]] }, F: { g: [8, 12 + h, -2], e: [0.1, 0, 1], f: [L(16, 34, h / 8), 4] } }); }, (J, t) => { const a = t * Math.PI * 2 + Math.PI / 2, n = 14, c = J.hand.map(h => h), p = k => { const q = k / n, x = L(c[0][0], c[1][0], q), b = Math.sin(q * Math.PI), r = 92 * Math.pow(b, 0.6); return [x * (1 + b * 0.35), c[0][1] + Math.sin(a) * r * (Math.sin(a) < 0 ? 1.0 : 1.05), c[0][2] - Math.cos(a) * r]; }; return Array.from({ length: n }, (_, k) => cyl(p(k), p(k + 1), 0.6, 1)); }, { loop: 0.75 })
  };
  Object.assign(MOVES, jumps(), stretches());

  /* ---------- Sauts et lancers ----------
     Un cycle complet tient dans t, de 0 à 1 : élan, impulsion, vol, réception, retour. at : moment où commence le deuxième temps affiché */
  function jumps() {
    const ez = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, cl = v => Math.max(0, Math.min(1, v));
    /* valeur entre des repères [temps, valeur] ; valeur : nombre ou liste */
    const key = (t, l) => { let i = 1; while (i < l.length - 1 && t > l[i][0]) i++; const [a, u] = l[i - 1], [b, v] = l[i], k = ez((t - a) / (b - a)); return Array.isArray(u) ? u.map((x, q) => L(x, v[q], k)) : L(u, v, k); };
    const arc = (t, a, b, h) => t > a && t < b ? 4 * h * (t - a) / (b - a) * (1 - (t - a) / (b - a)) : 0;
    const BACK = [[0.28, -0.72, -0.64], [0.12, -0.8, -0.6]], UPW = [[0.3, 0.92, 0.3], [0.05, 1, 0.12]], FRONT = [[0.3, -0.35, 0.9], [0.05, 0.1, 1]], arms = (A, B, k) => ({ a: A.map((v, i) => v.map((x, q) => L(x, B[i][q], k))) });
    const leap = (t, o = {}) => {
      const H = o.h || 26, c = key(t, [[0, 0], [0.3, 1], [0.42, 0], [0.7, 0.08], [0.82, 0.85], [1, 0]]), h = arc(t, 0.42, 0.7, H), fly = Math.sin(Math.PI * cl((t - 0.42) / 0.28)), k = fly * (o.tuck || 0), P = squat(c, { low: o.low || 60, lean: o.lean || 34, back: -19 });
      P.p = [0, P.p[1] + h, P.p[2]]; P.F = { g: [13, 9 + h + k * 46, -2 + k * 26], e: [0.3, 0.3 * k, 1], f: [34 * fly * (1 - k), 14] }; const up = key(t, [[0, 0.25], [0.3, 0], [0.46, 1], [0.66, 1], [0.82, 0.55], [1, 0.25]]);
      P.A = up < 0.55 ? arms(BACK, FRONT, up / 0.55) : arms(FRONT, o.tuck ? FRONT : UPW, (up - 0.55) / 0.45); return P;
    };
    /* sol qui défile : le corps reste dans le cadre pendant les déplacements vers l'avant */
    const track = f => (J, t) => { const z = f(t) * 70; return [-2, -1, 0, 1, 2].map(i => box([0, 0.6, i * 70 - z % 70], [46, 1.2, 2.5])); };
    const J1 = { loop: 2.5, at: 0.7 }, LJ = ['load', 'land'], side = (k, a, b) => k > 0 ? a : b;
    const runner = (t, o) => { const w = t * 2 * Math.PI, leg = q => { const s = Math.sin(w + q * Math.PI), u = Math.max(0, s), d = Math.max(0, -s); return { a: [[0.04, L(-1, o.up, u), L(0.02, 1, u) - d * o.push], [0.01, -1 + 0.25 * d, L(-0.05, -0.18, u) - d * o.push * 1.4]], f: [30 * d + 8 * u, 4] }; }, arm = q => { const s = Math.sin(w + q * Math.PI); return { a: [[0.16, -0.95, -0.75 * s], [-0.08, 0.1 + 0.5 * Math.max(0, -s), 1 - 0.4 * Math.max(0, s)]] }; }; return stand({ p: [0, 90 + Math.abs(Math.cos(w)) * -2 + Math.abs(Math.sin(w)) * o.h, 0], r: [o.lean, -5 * Math.sin(w), 0], s: [0, 8 * Math.sin(w), 0], n: -3, F: [leg(0), leg(1)], A: [arm(0), arm(1)] }); };
    /* foulée : angles de la cuisse (T, vers l'avant) et du genou (K) pendant un cycle, 0 = pose du pied ; off : fin de l'appui ; h : hauteur du vol.
       Le bassin est placé pour que le pied d'appui touche le sol. */
    const cyc = (q, k) => { const n = k.length, x = ((q % 1) + 1) % 1; let i = n - 1; while (i && k[i][0] > x) i--; const a = k[(i + n - 1) % n], b = k[i], c = k[(i + 1) % n], e = k[(i + 2) % n], u = (x - b[0]) / (((c[0] - b[0]) % 1 + 1) % 1 || 1); return 0.5 * (2 * b[1] + (c[1] - a[1]) * u + (2 * a[1] - 5 * b[1] + 4 * c[1] - e[1]) * u * u + (3 * b[1] - a[1] - 3 * c[1] + e[1]) * u * u * u); };
    const GAIT = {
      run: { T: [[0, 22], [0.16, 2], [0.36, -23], [0.5, -14], [0.66, 20], [0.82, 38]], K: [[0, 14], [0.14, 34], [0.36, 14], [0.5, 62], [0.64, 98], [0.82, 62]], off: 0.36, h: 5, lean: 6, arm: 30 },
      sprint: { T: [[0, 24], [0.15, 0], [0.32, -30], [0.48, -16], [0.64, 34], [0.8, 64]], K: [[0, 18], [0.12, 32], [0.32, 10], [0.46, 72], [0.6, 118], [0.8, 86]], off: 0.32, h: 8, lean: 12, arm: 44 },
      walk: { T: [[0, 24], [0.25, 4], [0.5, -17], [0.64, -10], [0.8, 20], [0.91, 27]], K: [[0, 5], [0.13, 15], [0.35, 5], [0.5, 12], [0.66, 50], [0.76, 54], [0.91, 12]], off: 0.5, h: 0, lean: 2, arm: 18, long: 1 }
    };
    const stride = (t, k) => {
      const G = GAIT[k], w = 2 * Math.PI, at = q => ({ a: cyc(q, G.T), k: cyc(q, G.K) }), toe = q => cyc(q, [[0, -6], [0.1, 0], [G.off * 0.7, 8], [G.off, 34], [0.68, 46], [0.86, 14]]), drop = q => { const { a, k } = at(q); return LEG.l[0] * Math.cos(a * RAD) + LEG.l[1] * Math.cos((a - k) * RAD) + 12 + 11 * Math.max(0, Math.sin(toe(q) * RAD)); };
      const q = (t % 0.5 + 0.5) % 0.5, y = q < G.off ? drop(q) : (f => L(drop(G.off), drop(0), f) + G.h * Math.sin(Math.PI * f))((q - G.off) / (0.5 - G.off || 1));
      const leg = i => { const u = t + i * 0.5, { a, k } = at(u); return { a: [sag(a, 0.03), sag(a - k, 0.02)], f: [Math.max(-8, toe(u)), 4] }; }, arm = i => { const s = -Math.cos((t + i * 0.5) * w) * G.arm - 10; return { a: G.long ? [sag(s + 8, 0.18), sag(s + 24, 0.06)] : [sag(s, 0.26), sag(s + 92 + s * 0.3, -0.24)] }; };
      return stand({ p: [0, y, 0], r: [G.lean, -5 * Math.cos(t * w), 0], s: [0, 9 * Math.cos(t * w), 0], n: -G.lean * 0.6, F: [leg(0), leg(1)], A: [arm(0), arm(1)] });
    };
    const clap = (t, hands, lift) => { const d = key(t, [[0, 0], [0.45, 1], [0.56, 0], [0.78, 0], [1, 0]]), u = arc(t, 0.56, 0.8, lift); return push(d, { hands: hands + u }); };
    const throwBall = f => (J, t) => [ball(f(J, t), 10, 1)], mid = J => mul(add(J.hand[0], J.hand[1]), 0.5);
    return {
      snapdown: def([0.85, 84, 1], ['up', 'freeze'], 1, 'jump', t => { const c = key(t, [[0, 0], [0.36, 0], [0.44, 0.9], [0.84, 0.9], [1, 0]]), r = key(t, [[0, 0], [0.3, 1], [0.36, 1], [0.42, 0], [1, 0]]), P = squat(c, { low: 60, lean: 34, back: -19 }); P.p[1] += r * 7; P.F = { g: [13, 9 + r * 7, -2 + r * 3], e: [0.3, 0, 1], f: [30 * r, 14] }; P.A = arms(r > 0 || c < 0.05 ? HANG.a : BACK, r > 0 ? UPW : BACK, r > 0 ? r : c); return P; }, null, { loop: 3, at: 0.4 }),
      pogo: def([0.5, 92, 1], ['hop'], 1, 'bounce', t => { const h = Math.max(0, Math.sin(t * Math.PI * 2)) * 11; return stand({ p: [0, 89 + h, 0], A: { a: [[0.42, -0.86, 0.1], [0.1, -0.4, 0.9]] }, F: { g: [8, 12 + h, -2], e: [0.1, 0, 1], f: [L(14, 34, h / 11), 4] } }); }, null, { loop: 0.62 }),
      squatjump: def([0.75, 96, 0.9], LJ, 1, 'jump', t => leap(t), null, J1),
      tuckjump: def([0.95, 100, 0.9], LJ, 1, 'jump', t => leap(t, { h: 34, tuck: 1 }), null, J1),
      broadjump: def([1.15, 88, 0.92], LJ, 1, 'jump', t => { const P = leap(t, { h: 20, lean: 42 }), f = Math.sin(Math.PI * cl((t - 0.42) / 0.28)), q = cl((t - 0.42) / 0.28); P.r = [P.r[0] + 16 * f, 0, 0]; P.F.g = [13, P.F.g[1] + 6 * f, -2 + (q < 0.5 ? -26 : 26) * f * Math.abs(2 * q - 1) * 1.3]; return P; }, track(t => ez((t - 0.4) / 0.32)), J1),
      skater: def([0.2, 80, 0.92], ['jump', 'land'], 1, 'jump', t => { const s = t < 0.5 ? 1 : -1, q = (t * 2) % 1, g = ez(q / 0.42), x = s * L(-30, 30, g), h = arc(q, 0.02, 0.42, 13), low = L(78, 70, Math.sin(Math.PI * cl((q - 0.36) / 0.5))), on = { abs: 1, g: [x + s * 3, 9 + h, 0], e: [s * 0.2, 0, 1], f: [14 * (h / 13), 4] }, off = { abs: 1, g: [x - s * L(6, 26, g), 22 + h, -26], e: [-s * 0.3, -0.4, 1], f: [44, 4] }, sw = s * (2 * g - 1), arm = k => ({ a: [[0.35, -0.85, 0.55 * k * sw], [-0.35 * Math.max(0, k * sw), -0.3, 0.8 * k * sw + 0.3]] }); return { p: [x * 0.93, low + h, -8], r: [26, s * 8, -s * 5], s: [8, -s * 12, 0], n: -18, A: [arm(-1), arm(1)], F: s > 0 ? [on, off] : [off, on] }; }, () => [box([33, 0.6, 0], [3, 1.2, 44]), box([-33, 0.6, 0], [3, 1.2, 44])], { loop: 2.4 }),
      lateralhop: def([0.2, 88, 0.96], ['hop'], 1, 'bounce', t => { const w = t * 2 * Math.PI, x = 15 * Math.cos(w), h = Math.abs(Math.sin(w)) * 12, f = d => ({ abs: 1, g: [x + d, 12 + h, -2], e: [0, 0, 1], f: [L(12, 32, h / 12), 2] }); return stand({ p: [x * 0.55, 85 + h * 0.8, -5], r: [12, 0, 0], n: -6, A: { a: [[0.5, -0.8, 0.1], [0.1, -0.2, 0.95]] }, F: [f(6), f(-6)] }); }, () => [box([0, 1.5, 0], [2.5, 3, 60], 0, 1)], { loop: 0.85 }),
      highknees: def([0.95, 92, 0.98], ['run'], 1, 'bounce', t => runner(t, { up: 0.05, push: 0, h: 3, lean: 2 }), null, { loop: 0.72 }),
      /* cardio : pas des exercices, seulement de quoi montrer l'allure du moment */
      jog: def([1.0, 92, 0.94], ['run'], 1, 'bounce', t => stride(t, 'run'), track(t => t * 2), { loop: 0.74 }),
      sprint: def([1.1, 92, 0.94], ['run'], 1, 'bounce', t => stride(t, 'sprint'), track(t => t * 3), { loop: 0.56 }),
      stroll: def([1.0, 92, 0.94], ['walk'], 1, 'bounce', t => stride(t, 'walk'), track(t => t * 2), { loop: 1.15 }),
      cycle: def([1.15, 88, 0.96], ['run'], 1, 'bounce', t => { const w = t * 2 * Math.PI, foot = q => { const a = w + q * Math.PI; return { g: [9, 33 + Math.cos(a) * 16, 12 + Math.sin(a) * 16], e: [0.08, 0.2, 1], f: [8 + 10 * Math.sin(a), 2] }; }; return { p: [0, 96, -16], r: [30, 0, 0], s: [10, 1.5 * Math.sin(w), 0], n: -22, A: { g: [17, 105, 44], e: [0.7, -0.6, -0.4], d: [0, -0.2, 1] }, F: [foot(0), foot(1)] }; }, (J, t) => { const w = t * 2 * Math.PI, c = [0, 33, 12], p = q => [0, 33 + Math.cos(w + q) * 16, 12 + Math.sin(w + q) * 16]; return [box([0, 83, -20], [13, 4, 25]), cyl([0, 82, -18], c, 2.2), cyl(c, [0, 98, 40], 2.2), cyl([-19, 102, 44], [19, 102, 44], 1.5), cyl([0, 98, 40], [0, 102, 44], 2), cyl([-2.5, 30, 46], [2.5, 30, 46], 24), cyl(c, [0, 30, 46], 2), cyl([-5, 33, 12], p(0).map((v, i) => i ? v : -5), 1.2, 1), cyl([5, 33, 12], p(Math.PI).map((v, i) => i ? v : 5), 1.2, 1), box([0, 2, -20], [44, 4, 6]), box([0, 2, 56], [44, 4, 6]), cyl([0, 4, -20], c, 2.2), cyl([0, 4, 56], [0, 30, 46], 2)]; }, { loop: 0.8 }),
      bound: def([1.15, 92, 0.94], ['run'], 1, 'jump', t => runner(t, { up: -0.12, push: 0.62, h: 15, lean: 9 }), track(t => t), { loop: 1.15 }),
      jumplunge: def([1.05, 84, 0.94], ['jump', 'land'], 1, 'lunge', t => { const s = t < 0.5 ? 1 : -1, q = (t * 2) % 1, g = ez((q - 0.22) / 0.4), h = arc(q, 0.2, 0.64, 20), y = key(q, [[0, 56], [0.2, 80], [0.42, 90], [0.64, 76], [1, 56]]), foot = k => { const f = k * s > 0 ? 1 - g : g; return { g: [10, L(17, 9, f) + h, L(-42, 34, f)], e: [0.1, 0, 1], f: [L(46, 4, f) + 20 * (h / 20) * f, 3] }; }, arm = k => { const f = k * s > 0 ? g : 1 - g; return { a: [[0.2, -0.9, L(-0.55, 0.5, f)], [0, L(-0.5, 0.35, f), L(0.4, 1, f)]] }; }; return { p: [0, y + h, -3], r: [8, 0, 0], s: [0, 0, 0], n: 0, A: [arm(1), arm(-1)], F: [foot(1), foot(-1)] }; }, null, { loop: 2.6 }),
      singlehop: def([0.7, 92, 0.98], ['hop'], 1, 'jump', t => { const h = Math.max(0, Math.sin(t * Math.PI * 2)) * 12; return stand({ p: [3, 86 + h, -3], r: [7, 0, 0], A: { a: [[0.5, -0.8, 0.1], [0.1, -0.25, 0.95]] }, F: [{ g: [6, 12 + h, -2], e: [0.1, 0, 1], f: [L(10, 34, h / 12), 4] }, { a: [[0.04, -0.94, 0.34], [0, -0.25, -0.97]], f: 'leg' }] }); }, null, { loop: 0.8 }),
      boxjump: def([1.05, 100, 0.86], ['jump', 'down'], 1, 'jump', t => {
        const c = key(t, [[0, 0], [0.18, 1], [0.27, 0.05], [0.42, 0.6], [0.56, 0], [1, 0]]), f = (a, b) => key(t, [[0, [9, -36]], [0.27, [9, -36]], [0.33, [58, -14]], [0.42, [53, 28]], [a, [53, 28]], [(a + b) / 2, [44, -20]], [b, [9, -36]], [1.01, [9, -36]]]), A = f(0.64, 0.8), B = f(0.8, 0.96), py = key(t, [[0, 92], [0.18, 62], [0.28, 96], [0.36, 124], [0.42, 112], [0.56, 136], [0.66, 130], [0.8, 92], [0.96, 92], [1.01, 92]]), pz = key(t, [[0, -36], [0.18, -52], [0.28, -34], [0.42, 12], [0.56, 27], [0.66, 14], [0.8, -24], [0.96, -36], [1.01, -36]]), up = key(t, [[0, 0.4], [0.18, 0], [0.3, 1], [0.42, 0.6], [0.6, 0.4], [1, 0.4]]), leg = v => ({ g: [12, v[0], v[1]], e: [0.2, 0.2, 1], f: [t > 0.27 && t < 0.4 ? 18 : 0, 8] });
        return { p: [0, py, pz], r: [L(2, 34, c), 0, 0], s: [0, 0, 0], n: L(0, -20, c), A: up < 0.55 ? arms(BACK, FRONT, up / 0.55) : arms(FRONT, UPW, (up - 0.55) / 0.45), F: [leg(A), leg(B)] };
      }, G.block([0, 22, 30], [62, 44, 46]), { loop: 4.2, at: 0.6 }),
      depthjump: def([1.05, 100, 0.86], ['down', 'jump'], 1, 'jump', t => {
        const hop = arc(t, 0.32, 0.6, 34), f = (a, b, lead) => key(t, [[0, [53, -34]], [lead, [53, -34]], [0.16, [44, -6]], [0.23, [9, 22]], [a, [9, 22]], [(a + b) / 2, [60, -16]], [b, [53, -34]], [1.01, [53, -34]]]), A = f(0.74, 0.86, 0.04), B = f(0.86, 0.97, 0.08), c = key(t, [[0, 0], [0.22, 0.1], [0.28, 0.55], [0.33, 0], [0.6, 0.1], [0.67, 0.8], [0.76, 0], [1, 0]]), py = key(t, [[0, 136], [0.1, 130], [0.22, 90], [0.28, 72], [0.33, 92], [0.6, 88], [0.67, 64], [0.76, 92], [0.86, 108], [0.96, 136], [1.01, 136]]), pz = key(t, [[0, -35], [0.22, 14], [0.28, 6], [0.33, 21], [0.6, 21], [0.67, 5], [0.76, 16], [0.96, -35], [1.01, -35]]), up = key(t, [[0, 0.3], [0.26, 0], [0.36, 1], [0.54, 1], [0.67, 0.5], [0.8, 0.3], [1, 0.3]]), leg = v => ({ g: [12, v[0] + hop, v[1]], e: [0.2, 0.2, 1], f: [hop ? 32 * Math.min(1, hop / 12) : 0, 8] });
        return { p: [0, py + hop, pz], r: [L(2, 34, c), 0, 0], s: [0, 0, 0], n: L(0, -20, c), A: up < 0.55 ? arms(BACK, FRONT, up / 0.55) : arms(FRONT, UPW, (up - 0.55) / 0.45), F: [leg(A), leg(B)] };
      }, G.block([0, 22, -38], [62, 44, 40]), { loop: 4.2, at: 0.27 }),
      incplyopush: def([1.15, 66, 1.05], ['down', 'burst'], 0, 'push', t => clap(t, 45, 12), G.block([0, 21, 48], [70, 42, 22]), { loop: 2.6, at: 0.45 }),
      plyopush: def(SIDE, ['down', 'burst'], 0, 'push', t => clap(t, 3, 14), null, { loop: 2.6, at: 0.45 }),
      burpee: def([1.12, 88, 0.86], ['down', 'jump'], 1, 'plank', t => {
        const b = push(0), hz = b.A.g[2], S0 = [0, 92.4, 18], C0 = [0, 44, 6], pk = key(t, [[0, [...S0, 0]], [0.18, [...C0, 66]], [0.3, [...b.p, b.r[0]]], [0.42, [...b.p, b.r[0]]], [0.54, [...C0, 66]], [0.66, [...S0, 0]], [1, [...S0, 0]]]), h = arc(t, 0.67, 0.88, 24), ft = key(t, [[0, [9, 20, 0]], [0.18, [13, 18, 22]], [0.3, [17, -78, b.r[0]]], [0.42, [17, -78, b.r[0]]], [0.54, [13, 18, 22]], [0.64, [9, 20, 0]], [1, [9, 20, 0]]]), hd = key(t, [[0, [24, 86, 24]], [0.18, [22, 3, hz]], [0.54, [22, 3, hz]], [0.68, [22, 206, 26]], [0.84, [22, 206, 26]], [1, [24, 86, 24]]]), d = key(t, [[0, [0.05, -1, 0.2]], [0.18, [0, 0, 1]], [0.54, [0, 0, 1]], [0.68, [0, 1, 0.1]], [0.84, [0, 1, 0.1]], [1, [0.05, -1, 0.2]]]);
        return { p: [0, pk[1] + h, pk[2]], r: [pk[3], 0, 0], s: [t > 0.1 && t < 0.6 ? 2 : 0, 0, 0], n: -0.22 * pk[3], A: { g: [hd[0], hd[1] + h, hd[2]], d, e: [0.8, 0.1, -0.8] }, F: { g: [10, ft[0] + h, ft[1]], e: [0.15, 0.1, 1], f: [ft[2] + 30 * Math.min(1, h / 10), 6] } };
      }, null, { loop: 4, at: 0.5 }),
      mountain: def([1.1, 50, 1.1], ['run'], 1, 'plank', t => { const b = push(0), w = t * 2 * Math.PI, f = k => { const u = ez(0.5 + 0.5 * Math.sin(w + k * Math.PI)); return { g: [9, L(17, 24, u), L(-78, -8, u)], e: [0.15, L(-0.8, -0.2, u), 1], f: [L(75, 50, u), 2] }; }; b.p = [0, b.p[1] + 3, b.p[2]]; b.F = [f(0), f(1)]; return b; }, null, { loop: 0.95 }),
      medslam: def([0.9, 96, 0.88], ['reach', 'slam'], 1, 'throw', t => { const c = key(t, [[0, 1], [0.12, 1], [0.48, 0], [0.56, 0], [0.68, 1], [1.01, 1]]), y = key(t, [[0, 18], [0.12, 18], [0.48, 206], [0.56, 208], [0.68, 18], [1.01, 18]]), z = key(t, [[0, 44], [0.12, 44], [0.3, 54], [0.48, 4], [0.56, 2], [0.62, 50], [0.68, 44], [1.01, 44]]), P = squat(c, { low: 56, lean: 58, back: -26 }); P.A = { g: [9, y, z], e: [1, -0.2, -0.2] }; P.s = [L(-8, 22, c), 0, 0]; return P; }, throwBall(J => mid(J)), { loop: 2.8, at: 0.54 }),
      medchest: def([1.1, 98, 0.9], ['load', 'throw'], 1, 'throw', t => { const e = key(t, [[0, 0], [0.34, 0], [0.42, 1], [0.6, 1], [0.8, 0], [1.01, 0]]); return stand({ p: [0, 88, -14 + 5 * e], r: [L(2, 9, e), 0, 0], A: { g: [10, L(126, 130, e), L(14, 48, e)], e: [1, -0.5, -0.2] }, F: [{ g: [11, 9, 10], e: [0.15, 0, 1], f: [0, 6] }, { g: [11, 9, -32], e: [0.2, 0, 1], f: [8, 14] }] }); }, both((J, t) => { const w = key(t, [[0, 0], [0.42, 0], [0.43, 0.06], [0.53, 1], [0.66, 0], [1.01, 0]]), m = mid(J); return [ball([0, L(m[1], 134, w), L(m[2] + 8, 92, w)], 10, 1)]; }, G.wall(104)), { loop: 2.4, at: 0.36 }),
      medtwist: def([0.35, 94, 0.94], ['load', 'throw'], 1, 'throw', t => { const k = key(t, [[0, -1], [0.3, -1], [0.44, 1], [0.6, 1], [1.01, -1]]); return stand({ p: [4 * k, 85, -6], r: [9, 24 * k, 0], s: [5, 30 * k, 0], ny: -10 * k, A: [{ o: [L(-14, -8, (k + 1) / 2), -22, L(34, 48, (k + 1) / 2)], c: 1, e: [0.8, -0.8, 0] }, { o: [L(-8, -14, (k + 1) / 2), -22, L(48, 34, (k + 1) / 2)], c: 1, e: [0.8, -0.8, 0] }], F: { g: [20, 9, -2], e: [0.35, 0, 1], f: [0, 18] } }); }, throwBall(J => mid(J)), { loop: 2.4, at: 0.3 })
    };
  }

  /* ---------- Étirements et mobilité ---------- */
  function stretches() {
    const hold = { hold: 1 }, B = ['breathe'], H = (v, f, g) => def(v, B, 1, 'stretch', f, g, hold), sh = a => Math.sin(a * 2 * Math.PI), KNEEL = { a: [[0.04, -1, 0], [0, -0.04, -1]], f: [166, 2] }, mat = (z0 = -60, z1 = 60) => () => [box([0, 0.8, (z0 + z1) / 2], [62, 1.6, z1 - z0])];
    return {
      quadstretch: H([1.2, 92, 1.02], t => stand({ p: [-3, 92, -0.6], r: [L(0, -3, t), 0, 0], A: [{ g: [12, 79, -27], e: [0.5, 0, -1] }, { a: [[0.75, -0.2, 0.6], [0.5, 0, 0.85]] }], F: [{ a: [[-0.02, -1, L(0.02, -0.08, t)], [0, 0.8, -0.6]], f: 'leg' }, { g: [6, 9, -2], e: [0.05, 0, 1], f: [0, 4] }] })),
      hipflex: H([1.15, 66, 1.08], t => ({ p: [0, L(47, 44, t), L(-4, 3, t)], r: [L(4, -2, t), 0, 0], s: [-2, 0, 0], n: 0, A: [{ g: [14, 58, 32], e: [1, -0.2, -0.3] }, { abs: 1, g: [2, 60, 33], e: [1, -0.2, -0.3] }], F: [{ g: [10, 9, 38], e: [0.1, 0.3, 1], f: [0, 4] }, { a: [[0.03, L(-0.9, -0.84, t), L(-0.42, -0.54, t)], [0, -0.04, -1]], f: [166, 2] }] }), mat()),
      hamstretch: H([1.15, 84, 1.02], t => ({ p: [0, 82, -22], r: [L(40, 50, t), 0, 0], s: [4, 0, 0], n: -18, A: { g: [13, 66, 10], e: [0.9, 0.2, -0.6] }, F: [{ g: [10, 11, 34], e: [0.05, 0.1, 1], f: [-30, 4] }, { g: [10, 9, -16], e: [0.2, 0, 1], f: [0, 12] }] })),
      seatedfold: H([1.15, 44, 1.14], t => ({ p: [0, 11, -34], r: [L(22, 30, t), 0, 0], s: [L(34, 44, t), 0, 0], n: -8, A: { g: [11, 17, L(34, 42, t)], e: [1, 0.2, 0] }, F: { a: [[0.04, -0.02, 1], [0.01, -0.04, 1]], f: 'leg' } }), mat(-60, 60)),
      calfstretch: H([1.15, 88, 0.96], t => ({ p: [0, 82, L(-4, 0, t)], r: [14, 0, 0], s: [0, 0, 0], n: -8, A: { g: [17, 128, 54], d: [0, 1, 0.2], e: [0.6, -1, -0.2] }, F: [{ g: [9, 9, 24], e: [0.1, 0, 1], f: [0, 3] }, { g: [9, 9, -36], e: [0.05, 0, 1], f: [0, 3] }] }), G.wall(58)),
      butterfly: H([0.45, 46, 1.16], t => ({ p: [0, 11, -16], r: [L(4, 12, t), 0, 0], s: [L(6, 14, t), 0, 0], n: -4, A: { g: [7, 15, 18], e: [1, 0.1, 0] }, F: { g: [5, 8, 18], e: [1, L(0.55, 0.3, t), 0.1], f: [-10, 40] } }), mat(-50, 50)),
      figure4: H([1.0, 46, 1.14], t => onBack(10.5, 6, [0, 0, 0], { n: 8, A: [{ abs: 1, g: [2, 36, 12], e: [1, 0, -0.2] }, { abs: 1, g: [-19, 36, 12], e: [1, 0, -0.2] }], F: [{ a: [[0.62, 0.78, 0.1], [-1, L(0.1, 0.2, t), 0.12]], f: 'leg' }, { a: [[0.02, 1, L(0.3, 0.1, t)], [0, -0.12, 1]], f: 'leg' }] }), mat()),
      lyingtwist: H([0.75, 46, 1.12], t => ({ p: [0, 14, 8], r: [-38, -90, 90], s: [0, 48, 0], n: 0, A: { a: [[1, -0.04, -0.12], [1, -0.05, 0]] }, F: [{ a: [[-0.9, 0.2, 0.36], [-0.1, -0.06, 1]], f: 'leg' }, { a: [[0.9, -0.02, 0.36], [0.1, 0, 1]], f: 'leg' }] }), mat()),
      childpose: H([1.12, 40, 1.16], t => ({ p: [0, 26, -34], r: [L(78, 84, t), 0, 0], s: [L(30, 24, t), 0, 0], n: 4, A: { a: [[0.2, -0.2, 1], [0.02, -0.12, 1]] }, F: { a: [[0.22, -0.42, 0.92], [-0.06, -0.06, -1]], f: [166, 2] } }), mat(-76, 76)),
      cobra: H([1.12, 46, 1.14], t => ({ p: [0, 11.5, -22], r: [82, 0, 0], s: [L(-38, -48, t), 0, 0], n: -14, A: { g: [22, 3, 26], d: [0, 0, 1], e: [0.3, 0.1, -1] }, F: { a: [[0.06, -0.06, -1], [0.02, -0.02, -1]], f: [160, 2] } }), mat(-104, 60)),
      chestdoor: H([0.35, 106, 1.02], t => stand({ r: [0, L(-14, -26, t), 0], s: [0, L(-4, -8, t), 0], ny: -12, A: [{ a: [[0.96, 0.12, -0.3], [0.04, 1, -0.05]] }, HANG], F: [{ g: [10, 9, 12], e: [0.1, 0, 1], f: [0, 4] }, { g: [10, 9, -18], e: [0.1, 0, 1], f: [0, 8] }] }), J => [box([J.el[0][0] + 5, 85, J.el[0][2] - 6], [3, 170, 44])]),
      shouldercross: H([0.3, 112, 1.1], t => stand({ A: [{ a: [[L(-0.45, -0.58, t), -0.06, 0.85], [-1, 0, 0.1]] }, { a: [[0.28, -0.42, 0.86], [-0.62, 0.8, 0.02]] }] })),
      tristretch: H([0.5, 116, 1.04], t => stand({ s: [-2, 0, 0], A: [{ a: [[L(0.16, 0.04, t), 1, 0.06], [-0.34, -0.9, -0.42]] }, { a: [[0.4, 0.95, -0.05], [-0.95, 0.35, -0.2]] }] })),
      sidebend: H([0.12, 100, 0.98], t => stand({ p: [4, 92, -0.6], s: [0, 0, L(20, 28, t)], nz: 6, A: [{ a: [[0.12, 1, 0.02], [-0.3, 0.95, 0]], c: 1 }, { a: HIPS }], F: { g: [17, 9, -2], e: [0.15, 0, 1], f: [0, 10] } })),
      neckstretch: H([0.2, 122, 1.14], t => stand({ nz: L(18, 26, t), A: [HANG, { a: [[0.78, 0.6, 0.12], [-0.72, 0.68, 0]] }] })),
      wriststretch: H([0.75, 112, 1.08], t => stand({ A: [{ a: [[0.02, -0.12, 1], [-0.06, -0.02, 1]] }, { abs: 1, g: [12, 138, L(58, 54, t)], e: [1, -0.6, -0.2] }] })),
      armcircle: def([0.3, 100, 0.94], ['round'], 1, 'mobile', t => { const a = t * 2 * Math.PI, r = 0.42, d = [0.95, 0.05 + r * Math.sin(a), r * Math.cos(a)]; return stand({ A: { a: [d, d] } }); }, null, { loop: 1.9 }),
      legswing: def([1.15, 90, 0.98], ['swing'], 1, 'mobile', t => { const a = 46 * sh(t) + 8; return stand({ p: [-3, 92, -0.6], r: [-3 * sh(t), 0, 0], A: [{ a: [[0.9, -0.2, -0.3 * sh(t)], [0.8, -0.1, 0.3]] }, { a: [[0.8, -0.3, 0.3], [0.7, -0.1, 0.6]] }], F: [{ a: [sag(a, 0.03), sag(a - 6 - 8 * Math.max(0, -sh(t)), 0)], f: 'leg' }, { g: [6, 9, -2], e: [0.05, 0, 1], f: [0, 4] }] }); }, null, { loop: 2 }),
      catcow: def([1.12, 48, 1.14], ['round', 'arch'], 1, 'mobile', t => ({ p: [0, 51, -20], r: [L(88, 78, t), 0, 0], s: [L(-14, 26, t), 0, 0], n: L(-30, 26, t), A: { g: [17, 3, 30], d: [0, 0, 1], e: [0.6, 0, -1] }, F: KNEEL }), mat(-70, 50), { slow: 1.3 }),
      greatest: def([0.95, 66, 1], ['open', 'close'], 1, 'mobile', t => ({ p: [0, 45, -4], r: [58, 0, 0], s: [6, L(0, -44, t), 0], n: -10, ny: L(0, -20, t), A: [{ a: [[L(0.3, 0.5, t), L(-0.95, 0.9, t), 0.1], [0.05, L(-0.6, 1, t), L(0.5, 0.05, t)]] }, { g: [15, 3, 28], d: [0, 0, 1], e: [0.6, 0, -1] }], F: [{ g: [13, 9, 34], e: [0.25, 0.5, 1], f: [0, 6] }, { g: [8, 17, -78], e: [0, -0.3, 1], f: [56, 2] }] }), mat(-90, 60), { slow: 1.2 }),
      deepsquat: H([0.22, 66, 1.1], t => ({ p: [0, L(38, 35, t), -15], r: [16, 0, 0], s: [6, 0, 0], n: -10, A: { g: [4, 66, 26], e: [1, -0.5, -0.1] }, F: { g: [18, 9, -2], e: [0.75, 0.1, 1], f: [0, 28] } })),
      inchworm: def([1.12, 60, 1.02], ['reach', 'back'], 1, 'mobile', t => { const b = push(0); return { p: [0, L(86, b.p[1], t) + 12 * Math.sin(Math.PI * t), L(-84, b.p[2], t)], r: [L(142, b.r[0], t), 0, 0], s: [L(16, 0, t), 0, 0], n: L(4, -14, t), A: { g: [L(17, 24, t), 3, L(-40, b.A.g[2], t)], d: [0, 0, 1], e: [0.8, 0.5, -0.6] }, F: { g: [8, L(11, 17, t), -78], e: [0, 0.2, 1], f: [L(10, b.r[0], t), 2] } }; }, null, { slow: 1.4 })
    };
  }
  function calf(t, A) { const y = L(9, 25, t); return stand({ p: [0, y + 83.4, 0], A, F: { g: [10, y, L(-4, 1, t)], e: [0.05, 0, 1], f: [L(-16, 38, t), 4] } }); }

  /* cadrage automatique : étendue du mouvement vue sous l'angle de la pose, en centimètres */
  function extent(d) {
    if (d.box) return d.box; let x0 = 1e3, x1 = -1e3, y0 = 0, y1 = 0; const c = Math.cos(d.v[0]), s = Math.sin(d.v[0]);
    const see = (p, r) => { const x = c * p[0] + s * p[2], k = 560 / (560 + s * p[0] - c * p[2]); x0 = Math.min(x0, x * k - r); x1 = Math.max(x1, x * k + r); y1 = Math.max(y1, p[1] * k + r); };
    for (let i = 0; i <= 14; i++) { const t = i / 14, { J } = solve(d.f(t)); [...J.hand.map(p => [p, 15]), ...J.el.map(p => [p, 5]), ...J.knee.map(p => [p, 7]), ...J.foot.map(p => [p, 19]), [J.head, 12], [J.pel, 14]].forEach(q => see(...q)); d.g(J, t).forEach(g => { if (g.t === 0 && g.r > 4) { see(g.a, g.r); see(g.b, g.r); } else if (g.t === 2 && g.r > 4) see(g.c, g.r); }); }
    return d.box = { x: (x0 + x1) / 2, w: (x1 - x0) / 2, y: (y0 + y1) / 2 - 2, h: (y1 - y0) / 2 + 6 };
  }
  /* avancement du mouvement à l'instant « s » : { t, k (temps en cours), e (effort, 0 à 1) } */
  function clockOf(d, s, still) {
    if (d.hold) return { t: still ? 0 : 0.5 + 0.5 * Math.sin(s * 1.6), k: 0, e: 0.85 };
    if (d.loop) { const t = still ? 0.2 : (s / d.loop) % 1; return { t, k: d.at && t >= d.at ? 1 : 0, e: 0.85 }; }
    const slow = d.slow || 1, ecc = (d.fast ? 0.8 : 2.1) * slow, con = d.fast ? 0.6 : 1.15, a = d.con ? con : ecc, b = d.con ? ecc : con, rest = 0.4, T = a + b + rest * 2, x = s % T;
    /* effort : on accélère puis on freine en fin de course ; retour : vitesse régulière, départ et arrivée en douceur */
    const push = v => v < 0.5 ? 4 * v * v * v : 1 - 4 * (1 - v) ** 3, brake = v => v - Math.sin(2 * Math.PI * v) / (2 * Math.PI), ea = d.con ? push : brake, eb = d.con ? brake : push;
    if (still) return { t: x < T / 2 ? 0 : 1, k: x < T / 2 ? 1 : 0, e: 0.8 };
    const t = x < a ? ea(x / a) : x < a + rest ? 1 : x < a + rest + b ? 1 - eb((x - a - rest) / b) : 0, k = x < a + rest * 0.6 ? 0 : x < T - rest * 0.4 ? 1 : 0; return { t, k, e: (k === 0) === !!d.con ? 1 : 0.6 };
  }
  /* ---------- Au repos : le personnage vit, sans se presser ----------
     Il respire lentement et laisse porter son poids sur une jambe puis sur l'autre : le bassin glisse et descend du côté libre, les épaules compensent,
     les bras pendent, coudes souples, et suivent le balancement avec un temps de retard ; le regard flâne. De temps en temps, un geste tranquille.
     Un geste dure d secondes ; f(q) reçoit l'avancée q (0 à 1), son intensité monte puis redescend.
     L, R : bras gauche et droit [bras, avant-bras] ; n, ny, nz : tête ; s : dos ; y, x : bassin ; up : épaules ; grip : poings, de -1 (doigts tendus) à 1 (serrés) */
  const LOOSE = [[0.24, -0.97, -0.05], [0.05, -0.9, 0.42]], HIPS = [[0.78, -0.58, -0.3], [-0.74, -0.46, 0.5]], sn = (q, n = 1) => Math.sin(q * n * 2 * Math.PI);
  const hold = (q, a = 0.25, b = 0.75) => smooth(0, a, q) * smooth(1, b, q);
  const GESTURES = {
    roll: { d: 4.6, f: q => ({ up: [1.8 + 1.8 * sn(q, 2), 1.8 + 1.8 * sn(q - 0.06, 2)], s: [2.5 * Math.cos(q * 4 * Math.PI), 0, 0], n: -3, nz: 3 * sn(q, 1) }) },
    hand: { d: 5.4, f: q => ({ R: [[0.2, -0.86, 0.42], [-0.34, 0.42 + 0.06 * sn(q, 2), 0.84]], n: 18, ny: -14, nz: -4, s: [3, -4, 0], grip: [0, -0.5 + 0.9 * hold(q, 0.5, 0.62)] }) },
    flex: { d: 5, f: q => ({ L: [[0.95, 0.1, 0.22], [-0.74 + 0.06 * sn(q, 2), 0.7, 0.16]], ny: 30, n: -2, s: [0, 7, -3], grip: [1, 0] }) },
    shake: { d: 3.4, f: q => ({ L: [[0.36, -0.92, 0.1], [0.3 + 0.22 * sn(q, 8), -0.9, 0.28]], R: [[0.36, -0.92, 0.1], [0.3 - 0.22 * sn(q, 8), -0.9, 0.28]], y: -1.2 * Math.abs(sn(q, 4)), s: [3, 0, 2.4 * sn(q, 4)], grip: [-0.6, -0.6] }) },
    neck: { d: 5.6, f: q => ({ nz: 15 * sn(q, 1), n: 8 * Math.cos(q * 2 * Math.PI) - 3, up: [0.8, 0.8], s: [0, 0, -3 * sn(q, 1)] }) },
    guard: { d: 4.4, f: q => { const jab = (a, b) => Math.max(0, Math.sin(Math.max(0, Math.min(1, (q - a) / (b - a))) * Math.PI)), l = jab(0.34, 0.46), r = jab(0.5, 0.64), arm = j => [[0.34 * (1 - j), -0.8 + 0.78 * j, 0.5 + 0.5 * j], [-0.2 + 0.1 * j, 0.78 * (1 - j) - 0.02, 0.46 + 0.5 * j]]; return { L: arm(l), R: arm(r), y: -3 + 1.1 * sn(q, 7), x: 1.6 * sn(q, 3.5), s: [9, -16 * l + 18 * r, 0], n: -7, up: [2, 2], grip: [1, 1] }; } },
    wave: { d: 3.4, f: q => ({ R: [[0.78, -0.3, 0.5], [0.16 + 0.34 * sn(q, 4), 0.94, 0.26]], nz: -5, ny: -6, s: [0, 0, -2], grip: [0, -0.8] }) },
    win: { d: 3.8, f: q => ({ L: [[0.96, 0.12 + 0.06 * sn(q, 4), 0.16], [-0.72, 0.7, 0.12]], R: [[0.96, 0.12 + 0.06 * sn(q, 4), 0.16], [-0.72, 0.7, 0.12]], y: -1 + 0.9 * sn(q, 4), n: -9, s: [-5, 0, 0], grip: [1, 1] }) },
    /* étirement lent, bras au-dessus de la tête, puis on relâche */
    stretch: { d: 6.4, f: q => { const k = hold(q, 0.35, 0.7); return { L: [[0.3, 0.95, -0.05], [-0.2, 0.98, 0]], R: [[0.3, 0.95, -0.05], [-0.2, 0.98, 0]], s: [-7 * k, 0, 2 * sn(q, 1)], n: -12 * k, y: 0.8 * k, up: [3, 3], grip: [-0.7, -0.7] }; } },
    /* regard par-dessus l'épaule */
    look: { d: 5.6, f: q => ({ s: [0, 13 * hold(q, 0.3, 0.7), 0], ny: 48 * hold(q, 0.3, 0.7), n: 3, nz: -2 }) },
    /* une main qui masse la nuque, tête penchée */
    nape: { d: 6, f: q => ({ R: [[0.48, 0.8, -0.37], [-0.9, -0.4 + 0.08 * sn(q, 3), 0.15]], n: 10 + 4 * sn(q, 3), nz: -9, ny: -6, s: [3, -3, -2], up: [0, 1.5], grip: [0, -0.3] }) },
    /* bras croisés, posé */
    cross: { d: 7.2, f: q => ({ L: [[0.02, -0.9, 0.44], [-0.95, 0.2, 0.25]], R: [[0.02, -0.92, 0.4], [-0.96, 0.08, 0.28]], s: [-1.5, 0, 0], n: 2 + 2 * sn(q, 1), ny: 8 * sn(q, 1), up: [1, 1], grip: [0.4, 0.4] }) }
  };
  /* o : s temps, b phase de la respiration, tired 0 à 1, hips mains sur les hanches 0 à 1, spin élan quand on le fait tourner,
     look [tête bas, tête côté], g { k nom du geste, q avancée } */
  function idle({ s, b, tired = 0, hips = 0, spin = 0, look = [0, 0], g = null }) {
    const br = Math.sin(b), w = s * 0.2, side = Math.tanh(2.1 * Math.sin(w)), sway = 2.1 * 0.2 * Math.cos(w) * (1 - side * side), mix = (a, c, k) => a.map((v, i) => v + (c[i] - v) * k);
    const G = g && GESTURES[g.k], q = G ? g.q : 0, k = G ? smooth(0, 0.18, q) * smooth(1, 0.8, q) : 0, v = G ? G.f(q) : {}, gs = v.s || [0, 0, 0], up = v.up || [0, 0];
    /* regard : deux lentes dérives qui ne se répètent pas */
    const gaze = 11 * Math.sin(s * 0.13 + 1) + 6 * Math.sin(s * 0.31 + 4), nod = 2 * Math.sin(s * 0.17) + 1.2 * Math.sin(s * 0.41 + 2);
    const arm = i => {
      const m = i ? -1 : 1, h = HIPS.map((x, j) => mix(LOOSE[j], x, hips)), lag = 0.035 * Math.sin(s * 0.47 + i * 1.9) + 0.025 * br - m * sway * 0.08, sw = spin * 0.16, out = Math.max(0, m * side) * 0.05;
      const a = [[h[0][0] + Math.abs(sw) * 0.8 + out, h[0][1], h[0][2] + lag + m * sw], [h[1][0] + Math.abs(sw) * 0.5 + out * 0.6, h[1][1], h[1][2] + lag * 1.7 + m * sw * 1.3 + 0.04 * Math.sin(s * 0.29 + i * 2.3)]], to = i ? v.R : v.L;
      return { a: to ? a.map((x, j) => mix(x, to[j], k)) : a, c: 1, up: 0.6 * br * (1 + tired) - 1.6 * tired + up[i] * k };
    };
    const gp = v.grip || [0, 0], grip = [0, 1].map(i => 0.12 + 0.06 * Math.sin(s * 0.37 + i * 2) + (gp[i] - 0.12) * k);
    return {
      p: [side * 2.9 + k * (v.x || 0), 92.1 - 0.45 * Math.abs(side) - 0.7 * tired + 0.12 * br + k * (v.y || 0), -0.6 - tired], r: [1.2 + 2 * tired, 2.6 * Math.sin(s * 0.11) - spin * 3, side * 4],
      s: [2.6 - 1.3 * br * (1 + tired * 0.6) + 11 * tired + gs[0] * k, -2.6 * Math.sin(s * 0.17) + 1.4 * Math.sin(s * 0.29) - spin * 7 + gs[1] * k, -side * 5 + 1.2 * Math.sin(s * 0.23) + gs[2] * k],
      n: 2.5 + 0.8 * br + nod + 9 * tired + look[0] + k * (v.n || 0), ny: gaze * (1 - k) * (look[1] ? 0.3 : 1) - spin * 10 + look[1] + k * (v.ny || 0), nz: side * 2.8 + 1.5 * Math.sin(s * 0.23) + k * (v.nz || 0),
      A: [arm(0), arm(1)], F: [{ g: [10.6 + kx * 1.5, 9, 1.4], e: [0.16, 0, 1], f: [0, 9] }, { g: [11.6 + kx * 1.5, 9, -3.6], e: [0.22, 0, 1], f: [0, 14] }], grip
    };
  }
  /* pendant un exercice : un peu de vie par-dessus la pose (souffle, tête qui suit le mouvement avec retard, léger balancement), pour éviter l'effet automate */
  function soften(o, s, v = 0) {
    const S = o.s || [0, 0, 0];
    return Object.assign({}, o, { s: [S[0] + 0.9 * Math.sin(s * 1.05), S[1] + 1.1 * Math.sin(s * 0.47), S[2] + 0.8 * Math.sin(s * 0.39)], n: (o.n || 0) + 1.5 * Math.sin(s * 0.73) - v * 3, ny: (o.ny || 0) + 2 * Math.sin(s * 0.29), nz: (o.nz || 0) + 1.2 * Math.sin(s * 0.31) });
  }

  return { MOVES, solve, bind, clockOf, extent, idle, soften, GESTURES, GRIP, rest: () => solve({ p: PEL, A: { a: [sub(EL, SH), sub(WR, EL)] }, F: { a: [sub(KN, HIP), sub(AN, KN)], f: [0, 0] } }).M };
};
let Moves = Rig();
