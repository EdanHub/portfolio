/* Corps humain en 3D, sans image ni bibliothèque.
   1. Le corps est décrit par des volumes simples (ellipsoïdes et cônes arrondis) fondus entre eux,
      chaque muscle étant un volume nommé. Unités : centimètres, y vers le haut, z vers l'avant.
   2. Au chargement, la surface est calculée une fois sur une grille (« surface nets »).
   3. WebGL l'affiche ; chaque muscle a une chaleur (0 à 1) et un état sélectionné.
   Toucher un muscle appelle onPick(id). */
'use strict';
const Body = (() => {
  const MUSCLES = ['neutral', 'chest', 'shoulders', 'traps', 'lats', 'lowerback', 'abs', 'obliques', 'biceps', 'triceps', 'forearms', 'glutes', 'quads', 'adductors', 'hamstrings', 'calves'];
  const ID = Object.fromEntries(MUSCLES.map((m, i) => [m, i]));
  /* vue conseillée pour montrer un muscle : angle (0 = face, PI = dos), hauteur, cadrage */
  const VIEW = {
    chest: [0.25, 128, 1.9], shoulders: [0.5, 136, 1.9], traps: [Math.PI - 0.25, 140, 1.9], lats: [Math.PI - 0.35, 122, 1.8],
    lowerback: [Math.PI - 0.2, 106, 1.9], abs: [0.15, 106, 1.9], obliques: [0.6, 108, 1.9], biceps: [0.4, 124, 1.9], triceps: [Math.PI - 0.5, 126, 1.9],
    forearms: [0.4, 110, 1.8], glutes: [Math.PI - 0.35, 92, 1.8], quads: [0.35, 68, 1.6], adductors: [0.1, 74, 1.7], hamstrings: [Math.PI - 0.3, 70, 1.6], calves: [Math.PI - 0.35, 36, 1.7]
  };

  /* ---------- 1. Volumes ---------- */
  const prims = [];
  /* Trois silhouettes sur le même squelette : mêmes mouvements, mêmes muscles. La femme a ses propres volumes, le neutre reprend ceux de l'homme avec d'autres proportions.
     dx, kx : écart des épaules et des genoux ; wide, deep : largeur et épaisseur du tronc selon la hauteur ; arm, delt, leg, neck, head : grosseur ; soft : fondu entre muscles ; def : relief ; grow : effet de l'entraînement
     pad : épaisseur ajoutée par la corpulence, en cm, selon la zone ; rib, hip : largeur du squelette ; wear : 1 short, 2 short et haut */
  const SHAPES = {
    m: { dx: 0, kx: 0, wide: [[0, 1]], deep: [[0, 1]], arm: 1, delt: 1, hand: 1, leg: [[0, 1]], neck: 1, head: 1, trap: 1, soft: 1, def: 1, grow: 1, rib: 1, hip: 0.96, wear: 1,
      pad: { torso: [[86, 1.5], [98, 2.7], [108, 3], [118, 2.4], [130, 1.5], [145, 0.6]], leg: [[0, 0], [12, 0.4], [35, 0.8], [50, 0.6], [66, 1.3], [90, 1.7]], arm: 1.1, delt: 0.8, neck: 0.9, head: 0.4, belly: 1, hand: 0.2 } },
    f: { dx: -4.8, kx: -2.2, wide: [[0, 1]], deep: [[0, 1]], arm: 1, delt: 1, hand: 0.87, leg: [[0, 1]], neck: 1, head: 1, trap: 1, soft: 1.5, def: 0.6, grow: 0.6, rib: 0.79, hip: 1, wear: 2,
      pad: { torso: [[86, 2.2], [98, 2.3], [108, 2], [118, 1.5], [130, 1.1], [145, 0.5]], leg: [[0, 0], [12, 0.4], [35, 0.9], [50, 0.8], [66, 1.9], [90, 2.2]], arm: 1.2, delt: 0.8, neck: 0.6, head: 0.3, belly: 0.6, hand: 0.22 } },
    n: { dx: -1.9, kx: -0.6, wide: [[88, 1.03], [98, 0.96], [112, 0.87], [125, 0.89], [150, 0.86]], deep: [[88, 1.02], [112, 0.87], [145, 0.87]], arm: 0.85, delt: 0.82, hand: 0.93, leg: [[0, 0.93], [14, 0.89], [40, 0.92], [60, 0.95], [92, 1.02]], neck: 0.86, trap: 0.8, head: 0.96, soft: 1.8, def: 0.62, grow: 0.8, rib: 0.89, hip: 0.98, wear: 2,
      pad: { torso: [[86, 1.8], [98, 2.5], [108, 2.6], [118, 2], [130, 1.3], [145, 0.6]], leg: [[0, 0], [12, 0.4], [35, 0.8], [50, 0.7], [66, 1.6], [90, 1.9]], arm: 1.1, delt: 0.8, neck: 0.7, head: 0.35, belly: 0.8, hand: 0.2 } }
  };
  /* corpulence, de 0 à 4 : épaisseur, netteté des muscles et fondu. 1 est la silhouette d'origine */
  const FAT = [{ a: -0.4, def: 1.2, soft: 0.85 }, { a: 0, def: 1, soft: 1 }, { a: 0.5, def: 0.7, soft: 1.3 }, { a: 1.1, def: 0.42, soft: 1.8 }, { a: 1.8, def: 0.2, soft: 2.3 }];
  const FIG = {};
  const figure = key => FIG[key] || (FIG[key] = (s => { const f = FAT[+key[1]]; return Object.assign({}, s, { key, kind: key[0], a: f.a, def: s.def * f.def, soft: s.soft * f.soft, dx: s.dx + Math.max(0, f.a) * 1.4, hang: Math.max(0, f.a) * 0.05 }); })(SHAPES[key[0]]));
  let shape = figure('m1'), part = 'torso';
  const level = (t, y) => { if (y <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (y < t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return t[t.length - 1][1]; };
  /* épaisseur ajoutée à une hauteur ; un corps très sec ne perd pas autant qu'un corps rond gagne */
  const pad = y => { const p = shape.pad[part]; return shape.a * (typeof p === 'number' ? p : level(p, y)); };
  /* place et grosseur d'un volume dans la silhouette choisie : [x, z, largeur, épaisseur] */
  const fit = y => { if (part === 'hand') return [1, 1, 1, 1, 1]; if (part === 'torso') { const a = level(shape.wide, y), b = level(shape.deep, y); return [a, b, a, b]; } const g = part === 'arm' ? shape.arm : part === 'delt' ? shape.delt : part === 'leg' ? level(shape.leg, y) : part === 'neck' ? shape.neck : shape.head; return [1, 1, g, g, part === 'leg' ? g : 1]; };
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* who : nom du muscle, 'neutral' (zone sans muscle, en concurrence), null (ossature, jamais nommée) */
  const tag = who => who === null ? -1 : ID[who];
  function ell(who, c, r, k = 1.6, axis = [0, 1, 0]) {
    const Y = norm(axis), X = norm(cross(Y, [0, 0, 1])), Z = cross(X, Y);
    const [px, pz, sx, sz, g = 1] = fit(c[1]), f = pad(c[1]); prims.push({ e: 1, arm: part === 'arm' || part === 'delt' || part === 'hand', id: tag(who), k: k * (who && who !== 'neutral' ? shape.soft : 1), c: [10 + (c[0] * px - 10) * g, c[1], c[2] * pz], r: [r[0] * sx + f, (part === 'head' ? r[1] * sx : r[1]) + f * 0.5, r[2] * sz + f], X, Y, Z });
  }
  function cone(who, a, b, r1, r2, k = 2.5) {
    const [ax, az, s1] = fit(a[1]), [bx, bz, s2] = fit(b[1]), A = [a[0] * ax, a[1], a[2] * az], B = [b[0] * bx, b[1], b[2] * bz], R1 = r1 * s1 + pad(a[1]), R2 = r2 * s2 + pad(b[1]), m = Math.max(R1, R2) + 7;
    /* boîte englobante : au-delà, le volume ne compte pas (sauf pour le calcul complet d'un point) */
    prims.push({ e: 0, arm: part === 'arm' || part === 'delt' || part === 'hand', id: tag(who), k, a: A, b: B, r1: R1, r2: R2, lo: [0, 1, 2].map(i => Math.min(A[i], B[i]) - m), hi: [0, 1, 2].map(i => Math.max(A[i], B[i]) + m) });
  }
  function along(who, a, b, t, off, r, k = 1.4) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    ell(who, [a[0] + d[0] * t + off[0], a[1] + d[1] * t + off[1], a[2] + d[2] * t + off[2]], r, k, [-d[0], -d[1], -d[2]]);
  }
  /* articulations au repos, les mêmes que dans moves.js */
  const joints = s => ({ SH: [18.6 + s.dx, 143.5, -1.5], EL: [27.2 + s.dx, 117.5, -2.2], WR: [34.2 + s.dx, 93.5, 1.2], HA: [37.6 + s.dx, 80, 3], HIP: [9.2, 90, 0], KN: [10.8 + s.kx, 49.5, 0.8], AN: [11.6 + s.kx * 1.5, 9, -2] });
  /* ---------- Main ----------
     Paume, quatre doigts en trois phalanges, pouce. Main relâchée : doigts un peu fléchis, de plus en plus vers l'auriculaire, et ouverts en éventail.
     Repère : h le long de la main, w vers le pouce (l'avant), pn vers la paume. Chaque phalange garde son doigt (f, 1 à 5) et son rang (j) : le shader les plie pour serrer une poignée. */
  const RAD = Math.PI / 180, HANDS = {};
  function handOf(s) {
    const key = s.kind + s.dx; if (HANDS[key]) return HANDS[key];
    const { WR, HA } = joints(s), g = s.hand || 1, h = norm([HA[0] - WR[0], HA[1] - WR[1], HA[2] - WR[2]]), pn = norm([-1 + h[0] * h[0], h[1] * h[0], h[2] * h[0]]), w = cross(pn, h);
    const at = (a, b, c) => [0, 1, 2].map(i => WR[i] + (h[i] * a + w[i] * b + pn[i] * c) * g), along = (a, b, c) => norm([0, 1, 2].map(i => h[i] * a + w[i] * b + pn[i] * c));
    const dir = (sp, fl) => { const A = sp * RAD, C = fl * RAD; return [0, 1, 2].map(i => (h[i] * Math.cos(A) + w[i] * Math.sin(A)) * Math.cos(C) + pn[i] * Math.sin(C)); };
    const step = (p, d, l) => p.map((v, i) => v + d[i] * l * g), R = [[1, 0.88], [0.86, 0.77], [0.76, 0.6]];
    /* index, majeur, annulaire, auriculaire : [écart (°), place sur la largeur, recul de la jointure, longueur des phalanges, flexion cumulée (°), grosseur] */
    const fingers = [[6, 2.75, 0.2, [4.3, 2.6, 2.1], [10, 28, 40], 1], [1.5, 0.92, 0, [4.8, 2.9, 2.25], [13, 34, 47], 1.04], [-3.5, -0.92, 0.25, [4.5, 2.8, 2.15], [16, 40, 54], 0.97], [-9, -2.7, 1, [3.6, 2.2, 1.95], [21, 47, 62], 0.85]].map(([sp, wq, back, len, fl, rf]) => {
      const K = at(9.9 - back, wq, -0.2), J = [K], seg = []; let p = K;
      for (let j = 0; j < 3; j++) { const q = step(p, dir(sp, fl[j]), len[j]); seg.push([p, q, R[j][0] * rf * g, R[j][1] * rf * g]); J.push(q); p = q; }
      return { J, seg, meta: [at(1.3, wq * 0.62, 0.1), K, 1.05 * rf * g, 0.98 * rf * g], axis: norm(cross(dir(sp, 0), pn)) };
    });
    const td = [along(0.74, 0.6, 0.3), along(0.82, 0.36, 0.45), along(0.8, 0.16, 0.58)], tl = [4.4, 3.1, 2.7], tr = [[1.42, 1.12], [1.08, 0.98], [0.95, 0.74]], thumb = { J: [at(1.2, 1.75, 0.45)], seg: [], axis: norm(cross(td[0], along(0, -0.66, 0.75))) };
    for (let j = 0; j < 3; j++) { const p = thumb.J[j], q = step(p, td[j], tl[j]); thumb.seg.push([p, q, tr[j][0] * g, tr[j][1] * g]); thumb.J.push(q); }
    return (HANDS[key] = { WR, h, pn, w, g, at, td, fingers, thumb });
  }
  function hand() {
    const H = handOf(shape), { at, g, h } = H, put = (f, j) => { const p = prims[prims.length - 1]; p.f = f; p.j = j; };
    part = 'hand';
    cone(null, at(-0.6, -1.3, -0.05), at(-0.6, 1.3, -0.05), 1.6 * g, 1.6 * g, 1.6);              /* poignet, plus large qu'épais */
    ell('neutral', at(5, 0, 0.3), [1.05 * g, 4.5 * g, 3.7 * g], 1.2, h);                        /* paume */
    H.fingers.forEach((F, i) => { cone('neutral', ...F.meta, 1.1); put(i + 1, -1); });        /* métacarpiens */
    ell('neutral', at(3.2, 2.2, 0.9), [1.2 * g, 2.9 * g, 1.45 * g], 1.4, H.td[0]);             /* éminence du pouce */
    ell('neutral', at(5.2, -2.65, 0.55), [0.95 * g, 3.5 * g, 1 * g], 1.4, h);                   /* bord de l'auriculaire */
    H.fingers.forEach((F, i) => F.seg.forEach((s, j) => { cone('neutral', ...s, 0.45); put(i + 1, j); }));
    H.thumb.seg.forEach((s, j) => { cone('neutral', ...s, j ? 0.5 : 1.6); put(5, j); });
  }
  /* genou : rotule et son tendon ; cheville : malléoles et tendon d'Achille ; pied : voûte et orteils. g : taille */
  function knee(K, g) {
    ell('neutral', [K[0] + 0.1, 50.8, 5.1 * g], [2.1 * g, 2.5 * g, 1.3 * g], 1.3);
    cone(null, [K[0] + 0.2, 47.6, 5 * g], [K[0] + 0.4, 42.4, 3.9 * g], 0.95 * g, 0.8 * g, 1.3);
  }
  function foot(A, g, dx, fz) {
    const x = A[0];
    cone('neutral', [x, 12, -2], [x, 5, -2.9], 2.75 * g, 2.9 * g, 1.6);
    ell(null, [x + 2.5 * g, 9.8, -2.3], [0.9 * g, 1.3 * g, 1.1 * g], 1); ell(null, [x - 2.2 * g, 10.8, -1.8], [0.9 * g, 1.3 * g, 1.1 * g], 1);
    cone(null, [x + 0.1, 23, -5.4 * g], [x, 7, -5.4 * g], 1.15 * g, 1.05 * g, 1.8);
    cone('neutral', [x, 4, -3.4], [x + dx, 2.6, fz], 3.2 * g, 2.2 * g, 2.2);
    ell('neutral', [x + dx, 2, fz], [4.1 * g, 1.85 * g, 5 * g], 1.8, [0, 1, 0]);
    /* orteils : le gros, puis les quatre autres, en retrait l'un de l'autre */
    ell('neutral', [x - 1.2 * g, 1.6, fz + 5 * g], [1.35 * g, 1.2 * g, 2 * g], 0.9);
    [[1, 4.3], [2.6, 3.6], [4, 2.7], [5.1, 1.6]].forEach(([u, v]) => ell('neutral', [x + u * g, 1.3, fz + v * g], [0.8 * g, 0.9 * g, 1.3 * g], 0.8));
  }
  /* ventre : un volume que seule la corpulence fait apparaître */
  function belly() { const b = shape.a * shape.pad.belly; if (b > 0.2) { part = 'torso'; ell(null, [0, 104 - b * 1.5, 1.5 + b * 2.6], [8.5 + b * 1.2, 11 + b, 5 + b * 0.5], 7); } }
  /* keep : garde l'écart des épaules de la silhouette sèche, pour que la graisse se mesure autour des mêmes os */
  function volumes(key, keep) { shape = figure(key); if (keep) shape = Object.assign({}, shape, { dx: SHAPES[key[0]].dx }); prims.length = 0; shape.kind === 'f' ? woman() : man(); belly(); }
  /* Femme : cage thoracique étroite, taille marquée, bassin plus large que la taille, jambes rapprochées aux genoux, membres fins */
  function woman() {
    const D = shape.dx, K = shape.kx, { SH, EL, WR, HIP, KN, AN } = joints(shape);
    part = 'head';
    ell('neutral', [0, 170.8, 0.2], [6.7, 9.6, 8.5], 3);
    ell('neutral', [0, 163.4, 3.2], [4.5, 5.9, 5.3], 3);
    ell('neutral', [0, 166.5, 8.6], [0.9, 2, 1.3], 1.6);
    ell('neutral', [6.7, 167.5, -0.4], [0.8, 2.7, 1.7], 0.8);
    part = 'neck';
    cone('neutral', [0, 149, -1.8], [0, 161, -0.2], 4, 3.7, 3.4);
    cone('neutral', [1, 147.6, 3], [3.5, 159.5, -1], 0.9, 1, 1.6);
    part = 'torso';
    ell(null, [0, 130, -0.8], [12, 18.5, 8], 3);
    ell(null, [0, 111, -0.6], [9.8, 15, 6.9], 6);
    ell(null, [0, 95, -0.8], [13, 11.5, 8.4], 7);
    ell(null, [7, 141, -1.4], [8, 5.6, 4.8], 6, [0.25, 1, 0]);
    cone(null, [1.8, 145.4, 2.9], [12.4, 144.6, 0.2], 0.9, 1, 3);
    part = 'arm';
    cone(null, SH, EL, 3.5, 2.6, 2.5);
    cone(null, EL, [WR[0] - 0.3, WR[1] + 1.15, WR[2] - 0.15], 2.7, 1.65, 2);
    ell('neutral', EL, [2.7, 2.9, 2.6], 1.8);
    hand();
    part = 'leg';
    cone(null, HIP, KN, 7.4, 4.3, 3);
    cone(null, KN, AN, 3.9, 2.5, 2.5);
    ell(null, [KN[0], 50, 2.6], [2.9, 3.8, 2.4], 2.2);
    ell(null, [KN[0], 49, -1.6], [3.4, 3.6, 3], 1.8);
    knee(KN, 0.86); foot(AN, 0.88, 1.6, 10.8);
    part = 'torso';
    /* poitrine : une seule forme douce, comme sous un haut de sport */
    ell('chest', [6.6, 135.6, 3.4], [7, 7.4, 3.6], 3.4, [0.3, 1, 0.16]);
    ell('chest', [6.9, 129.6, 4.6], [6.2, 6, 5], 4.4, [0.12, 1, 0.1]);
    ell('chest', [0, 130.5, 5.2], [5, 5.6, 3.4], 4);
    cone('traps', [1.5, 155, -2.8], [10.4, 144.4, -2], 1.3, 1.6, 3.2);
    ell('traps', [4, 142, -5.4], [5.2, 8.6, 2.8], 2.8, [0.3, 1, 0]);
    ell('traps', [2, 128.5, -6.7], [2.5, 10.5, 2], 1.8, [0.1, 1, 0]);
    ell('lats', [8.4, 127.4, -4], [4.7, 11.8, 4.1], 2.2, [0.2, 1, 0.05]);
    ell('lats', [6, 116, -4.5], [4.1, 11, 3.1], 2.4, [0.26, 1, 0]);
    cone('lowerback', [2.6, 114.5, -5.4], [2.9, 98.5, -6.4], 2.1, 2.5, 1.8);
    [[120, 5.1], [113.4, 5], [106.8, 5.2]].forEach(([y, z]) => ell('abs', [2.7, y, z], [3, 3.9, 2], 1.4));
    ell('abs', [2.6, 96.8, 5.7], [3.2, 7.8, 2.3], 1.8, [-0.12, 1, 0]);
    ell('obliques', [7.3, 107.4, 1], [3.5, 9.8, 4.8], 3, [-0.06, 1, 0]);
    ell('obliques', [8, 118, 2.2], [3, 6.2, 4], 2.4, [0.24, 1, 0]);
    part = 'delt';
    ell('shoulders', [19.8 + D, 139.6, 1.2], [3.5, 6.6, 3.4], 2, [-0.42, 1, 0.1]);
    ell('shoulders', [20.9 + D, 138.8, -1.4], [3.3, 7.4, 3.6], 2, [-0.38, 1, 0]);
    ell('shoulders', [19.2 + D, 139.8, -3.9], [3.4, 5.8, 2.9], 2, [-0.42, 1, -0.1]);
    part = 'arm';
    along('biceps', SH, EL, 0.6, [-0.3, 0, 1.5], [2.5, 8, 2.4], 1.4);
    along('triceps', SH, EL, 0.52, [0.6, 0, -1.8], [2.8, 9.6, 2.6], 1.4);
    along('triceps', SH, EL, 0.5, [-1.1, 0, -1.3], [2, 8.6, 2.3], 1.4);
    along('forearms', EL, WR, 0.3, [0.6, 0, 0.5], [2.6, 9.2, 2.7], 1.5);
    along('forearms', EL, WR, 0.32, [-0.8, 0, -0.3], [2.2, 9, 2.5], 1.5);
    part = 'leg';
    ell('glutes', [6.8, 89.4, -5], [6.9, 8.4, 5.7], 2.4, [0.12, 1, 0]);
    ell('glutes', [10.4, 92.6, -1.6], [4.6, 10.5, 5.2], 4, [-0.04, 1, 0]);
    ell('quads', [11.5, 72.5, 1.6], [4.5, 19, 5], 2.4, [0.05, 1, 0]);
    ell('quads', [8.6, 72.5, 4.1], [4.1, 17.5, 3.9], 1.4, [0.01, 1, 0]);
    ell('quads', [7 + K * 0.2, 59, 3.2], [2.8, 6.8, 3.1], 1.4, [0.1, 1, 0]);
    ell('adductors', [5.2, 76.5, 0], [4, 12.5, 5.2], 1.8, [-0.16, 1, 0]);
    ell('hamstrings', [6.8, 67, -3.8], [3.7, 16, 4.1], 1.4, [-0.06, 1, 0]);
    ell('hamstrings', [11, 67, -3.3], [3.7, 16, 4.1], 1.4, [0.08, 1, 0]);
    ell('calves', [KN[0] - 1.9, 35, -3], [3.1, 10.4, 3.5], 1.4, [-0.02, 1, 0]);
    ell('calves', [KN[0] + 1.6, 36, -2.6], [2.9, 9.6, 3.3], 1.4, [0.04, 1, 0]);
    ell('calves', [KN[0] - 0.2, 24.5, -2.8], [2.4, 10, 2.3], 2.2);
    ell(null, [KN[0] - 0.1, 32, 1.3], [2.8, 14, 2.4], 2.4);
  }
  function man() {
  const D = shape.dx, K = shape.kx, { SH, EL, WR, HIP, KN, AN } = joints(shape);

  // ossature et zones neutres
  part = 'head';
  ell('neutral', [0, 170.5, 0.6], [7.3, 10.2, 9.2], 3);
  ell('neutral', [0, 163.2, 3.4], [5.2, 6.4, 6], 3);
  ell('neutral', [0, 166.5, 9.4], [1.1, 2.2, 1.5], 1.6);
  ell('neutral', [7.3, 167.5, -0.3], [0.9, 3, 1.9], 0.8);
  part = 'neck';
  cone('neutral', [0, 150, -1.6], [0, 161, 0.2], 5.9, 5.3, 2.5);
  cone('neutral', [1.2, 148.4, 4.2], [4.3, 160, -1], 1.3, 1.4, 1.2);
  part = 'torso';
  ell(null, [0, 129, -0.4], [15.2, 21, 10], 3);
  ell(null, [0, 107, -0.2], [12.4, 20, 8.2], 5);
  ell(null, [0, 93, -0.6], [13.6, 13, 8.8], 6);
  ell(null, [10.4, 141.6, -1.2], [11.4, 9, 7.2], 5);
  cone(null, [2, 146.4, 4.4], [17, 147, 1.4], 1.5, 1.7, 2.6);
  part = 'arm';
  cone(null, SH, EL, 4.6, 3.5, 2.5);
  cone(null, EL, [WR[0] - 0.3, WR[1] + 1.15, WR[2] - 0.15], 3.5, 2.2, 2);
  ell('neutral', EL, [3.4, 3.2, 3.2], 1.6);
  hand();
  part = 'leg';
  cone(null, HIP, KN, 8, 5, 3);
  cone(null, KN, AN, 4.6, 3, 2.5);
  ell(null, [10.7 + K, 49.8, 3.1], [3.3, 4.2, 2.7], 1.8);
  ell(null, [10.7 + K, 49, -2], [3.8, 3.6, 3.4], 1.6);
  knee([10.7 + K, 49.8], 1); foot(AN, 1, 1.8, 12.6);
  /* dentelé : quelques digitations sur le flanc, sous le pectoral */
  [[126.5, 3.4], [122.8, 3.0], [119.2, 2.4]].forEach(([y, z], i) => ell('obliques', [13.3 - i * 0.2, y, z], [1.3, 1.9, 1.5], 0.9, [0.55, 1, 0.35]));

  // tronc
  part = 'torso';

  ell('chest', [8.6, 133.4, 5.5], [8.5, 7.4, 4], 1.8, [0.34, 1, 0.2]);
  ell('chest', [13.4, 135.4, 4], [6, 6.6, 4.2], 2.4, [0.5, 1, 0.1]);
  ell('chest', [8.4, 139.4, 3.4], [8, 4.6, 4], 2.6, [0.4, 1, 0.2]);
  cone('traps', [2.4, 157, -3.2], [15, 148, -2.2], 3 * shape.trap, 3.1 * shape.trap, 3.6);
  ell('traps', [5, 143, -6.6], [6.6, 10, 3.6], 2.6, [0.3, 1, 0]);
  ell('traps', [2.4, 129, -8.2], [3, 11, 2.5], 1.6, [0.1, 1, 0]);
  ell('lats', [11, 127, -5], [6.4, 13, 5], 1.8, [0.2, 1, 0.05]);
  ell('lats', [7.8, 116, -5.6], [5.2, 12, 3.6], 2, [0.3, 1, 0]);
  cone('lowerback', [3.1, 115, -6.4], [3.5, 98, -6.8], 2.6, 2.9, 1.2);
  [[120, 7.2], [113, 7], [106, 6.7]].forEach(([y, z]) => ell('abs', [3.3, y, z], [3.5, 3.9, 2.4], 1));
  ell('abs', [2.9, 95.6, 6.4], [3.4, 8, 2.5], 1.4, [-0.16, 1, 0]);
  ell('obliques', [9.6, 105, 1.8], [3.9, 10, 5.8], 2.6, [0.08, 1, 0]);
  ell('obliques', [10.6, 117.6, 3.6], [3.2, 6, 4.4], 2, [0.35, 1, 0]);

  // bras
  part = 'delt';
  ell('shoulders', [20.1 + D, 141.4, 2.2], [5, 8, 4.6], 1.1, [-0.42, 1, 0.1]);
  ell('shoulders', [22 + D, 140.8, -1.4], [4.6, 8.6, 5], 1.1, [-0.36, 1, 0]);
  ell('shoulders', [19.4 + D, 141.4, -5], [4.8, 6.8, 3.9], 1.1, [-0.4, 1, -0.1]);
  part = 'arm';
  along('biceps', SH, EL, 0.6, [-0.4, 0, 2.3], [3.2, 8.2, 3.2], 1);
  along('triceps', SH, EL, 0.52, [0.9, 0, -2.7], [3.6, 9.8, 3.4], 1);
  along('triceps', SH, EL, 0.5, [-1.7, 0, -1.9], [2.4, 8.6, 2.9], 1);
  along('forearms', EL, WR, 0.3, [0.9, 0, 0.8], [3.3, 9.4, 3.5], 1.2);
  along('forearms', EL, WR, 0.32, [-1.2, 0, -0.4], [2.8, 9.2, 3.2], 1.2);

  // bassin et jambes
  part = 'leg';
  ell('glutes', [7.4, 90.6, -5.6], [7.6, 8.8, 5.9], 1.8, [0.15, 1, 0]);
  ell('glutes', [11.8, 95, -1.8], [3.9, 8, 5], 3.2, [-0.12, 1, 0]);
  ell('quads', [14, 70, 2.6], [4.6, 17, 5.4], 1.1, [-0.02, 1, 0]);
  ell('quads', [9.9, 72, 5.4], [4.1, 17.5, 4.1], 1, [-0.06, 1, 0]);
  ell('quads', [7.3, 58.4, 3.8], [3.3, 7, 3.8], 1, [0.16, 1, 0]);
  ell('adductors', [4.9, 76.5, 0.4], [4, 12.5, 5.4], 1.2, [-0.2, 1, 0]);
  ell('hamstrings', [7.9, 67, -4.6], [3.9, 16, 4.3], 1, [-0.05, 1, 0]);
  ell('hamstrings', [13.2, 67, -4], [3.7, 16, 4.3], 1, [0.04, 1, 0]);
  ell('calves', [9 + K, 34.4, -3.9], [3.7, 10.4, 4], 1, [-0.03, 1, 0]);
  ell('calves', [13.6 + K, 35.6, -3.4], [3.3, 9.6, 3.7], 1, [0.05, 1, 0]);
  ell('calves', [11.4 + K, 24, -3.6], [3, 10, 2.8], 2);
  ell(null, [12 + K, 32, 1.6], [3.6, 14, 3], 2);
  }

  const out = new Float64Array(4); /* distance, muscle, marge avec le muscle voisin, appartenance au bras (positif) ou au tronc */
  const QM = new Float64Array(16); let axp = null, axq = 1e3; /* distance à chaque muscle ; volume musculaire le plus proche, qui donne le sens des fibres */
  let hp = null, hq = 1e3, hh = 0; /* phalange la plus proche : son doigt, et l'avancée le long de l'os */
  function field(px, py, pz, full) {
    const x = Math.abs(px); let d = 1e3, limb = 1e3, near = 1e3, core = 1e3, best = 1e3, bid = 0, second = 1e3;
    if (full) { QM.fill(1e3); axp = null; axq = 1e3; hp = null; hq = 1e3; }
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i]; let q;
      if (p.e) {
        const dx = x - p.c[0], dy = py - p.c[1], dz = pz - p.c[2], far = Math.max(p.r[0], p.r[1], p.r[2]) + 7;
        if (dx > far || dx < -far || dy > far || dy < -far || dz > far || dz < -far) { if (!full) continue; }
        const a = (dx * p.X[0] + dy * p.X[1] + dz * p.X[2]) / p.r[0], b = (dx * p.Y[0] + dy * p.Y[1] + dz * p.Y[2]) / p.r[1], c = (dx * p.Z[0] + dy * p.Z[1] + dz * p.Z[2]) / p.r[2];
        const k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.hypot(a / p.r[0], b / p.r[1], c / p.r[2]);
        q = k1 < 1e-6 ? -Math.min(p.r[0], p.r[1], p.r[2]) : k0 * (k0 - 1) / k1;
      } else {
        if (!full && (x < p.lo[0] || x > p.hi[0] || py < p.lo[1] || py > p.hi[1] || pz < p.lo[2] || pz > p.hi[2])) continue;
        const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2], ax = x - p.a[0], ay = py - p.a[1], az = pz - p.a[2];
        const h = Math.max(0, Math.min(1, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)));
        q = Math.hypot(ax - bx * h, ay - by * h, az - bz * h) - (p.r1 + (p.r2 - p.r1) * h);
        if (full && p.f && q < hq) { hq = q; hp = p; hh = h; }
      }
      /* union adoucie ; sur un corps rond, les bras sont gardés à part */
      if (p.arm && shape.a > 0.3) { const h = Math.max(p.k - Math.abs(limb - q), 0) / p.k; limb = Math.min(limb, q) - h * h * p.k * 0.25; }
      else { const h = Math.max(p.k - Math.abs(d - q), 0) / p.k; d = Math.min(d, q) - h * h * p.k * 0.25; }
      if (full) { if (p.arm) near = Math.min(near, q); else core = Math.min(core, q); }
      if (full && p.id >= 0) {
        if (q < QM[p.id]) { QM[p.id] = q; if (p.id && q < axq) { axq = q; axp = p; } }
        if (p.id === bid) best = Math.min(best, q);
        else if (q < best) { second = best; best = q; bid = p.id; }
        else if (q < second) second = q;
      }
    }
    /* le bras se fond dans l'épaule, mais un mince vide le sépare du tronc sous l'aisselle */
    if (limb < 1e3) { core = d; near = limb; const low = Math.max(0, Math.min(1, (133 - py) / 6)), h = Math.max(2.5 - Math.abs(d - limb), 0) / 2.5, u = Math.min(d, limb) - h * h * 0.625, cut = Math.max(Math.min(d, limb), 2.8 - Math.abs(d - limb)); d = u + (cut - u) * low; }
    /* les cuisses peuvent se toucher, jamais se souder : un mince vide les sépare sous le bassin */
    const gap = 0.8 - x; if (gap > d && py < 84) d += (gap - d) * Math.min(1, (84 - py) / 3);
    out[0] = d; out[1] = bid; out[2] = second - best; out[3] = core - near;
    return d;
  }

  /* ---------- 2. Surface ----------
     Deux couches sur un même maillage. Les muscles : la silhouette la plus sèche, creusée entre deux muscles voisins.
     La peau et la graisse : pour chaque point du muscle, l'épaisseur jusqu'à la surface de chaque corpulence, mesurée le long de la normale.
     Le calcul prend une à trois secondes sur téléphone : il est fait à part (bodyworker.js), puis gardé jusqu'à la prochaine mise à jour. */
  /* grille [x0, y0, z0, nx, ny, nz] ; mirror : grille centrée en x, chaque moitié reprend l'autre */
  function nets(cell, [ox, oy, oz, nx, ny, nz], mirror) {
    const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), mid = mirror ? (nx - 1) / 2 : 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = mid; i < nx; i++) {
      const v = field(ox + i * cell, oy + j * cell, oz + k * cell); F[at(i, j, k)] = v; if (mirror) F[at(nx - 1 - i, j, k)] = v;
    }
    const cellV = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let n = 0, sx = 0, sy = 0, sz = 0;
      const edge = (a, b, c, a2, b2, c2) => {
        const u = F[at(i + a, j + b, k + c)], v = F[at(i + a2, j + b2, k + c2)];
        if ((u < 0) !== (v < 0)) { const t = u / (u - v); n++; sx += a + (a2 - a) * t; sy += b + (b2 - b) * t; sz += c + (c2 - c) * t; }
      };
      edge(0, 0, 0, 1, 0, 0); edge(0, 1, 0, 1, 1, 0); edge(0, 0, 1, 1, 0, 1); edge(0, 1, 1, 1, 1, 1);
      edge(0, 0, 0, 0, 1, 0); edge(1, 0, 0, 1, 1, 0); edge(0, 0, 1, 0, 1, 1); edge(1, 0, 1, 1, 1, 1);
      edge(0, 0, 0, 0, 0, 1); edge(1, 0, 0, 1, 0, 1); edge(0, 1, 0, 0, 1, 1); edge(1, 1, 0, 1, 1, 1);
      if (!n) continue;
      cellV[at(i, j, k)] = pos.length / 3;
      pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const v = F[at(i, j, k)] < 0;
      if (v !== (F[at(i + 1, j, k)] < 0)) quad(cellV[at(i, j - 1, k - 1)], cellV[at(i, j, k - 1)], cellV[at(i, j, k)], cellV[at(i, j - 1, k)], !v);
      if (v !== (F[at(i, j + 1, k)] < 0)) quad(cellV[at(i - 1, j, k - 1)], cellV[at(i - 1, j, k)], cellV[at(i, j, k)], cellV[at(i, j, k - 1)], !v);
      if (v !== (F[at(i, j, k + 1)] < 0)) quad(cellV[at(i - 1, j - 1, k)], cellV[at(i, j - 1, k)], cellV[at(i, j, k)], cellV[at(i - 1, j, k)], !v);
    }
    return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  }
  /* grand axe d'un volume : le sens des fibres du muscle */
  const axisOf = p => { if (!p.e) return norm([p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]]); const r = p.r, i = r[0] > r[1] ? (r[0] > r[2] ? 0 : 2) : (r[1] > r[2] ? 1 : 2); return [p.X, p.Y, p.Z][i]; };
  const isHead = (x, y) => y > 154 && Math.abs(x) < 13;
  /* sillon entre deux muscles : profondeur et largeur en cm, à corpulence la plus sèche */
  const GROOVE = 0.42, GW = 1.15, CAP = 3;
  /* La main est maillée à part, sur une grille de 3 mm : à 1 cm, les doigts se fondraient en moufle.
     Les deux maillages sont coupés en travers de l'avant-bras, juste avant le poignet (CUT, en cm), puis recousus bord à bord. */
  const HC = 0.3, CUT = -1.6;
  function handBox(H) {
    const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3], add = (p, r) => p.forEach((v, i) => { lo[i] = Math.min(lo[i], v - r - 1.2); hi[i] = Math.max(hi[i], v + r + 1.2); });
    H.fingers.forEach(F => { F.seg.forEach(s => { add(s[0], s[2]); add(s[1], s[3]); }); add(F.meta[0], F.meta[2]); }); H.thumb.seg.forEach(s => { add(s[0], s[2]); add(s[1], s[3]); });
    [-1, 1].forEach(a => [-1, 1].forEach(b => add([0, 1, 2].map(i => H.WR[i] + H.h[i] * (CUT - 2.4) + H.w[i] * a * 3.6 + H.pn[i] * b * 3.6), 0)));
    const o = lo.map(v => Math.floor(v / HC) * HC); return [...o, ...hi.map((v, i) => Math.ceil((v - o[i]) / HC) + 1)];
  }
  function join(A, M, H) {
    const { WR, h } = H, nA = A.pos.length / 3, nM = M.pos.length / 3;
    /* avancée le long de la main depuis le poignet ; -99 loin de la main */
    const sOf = (P, v, far) => { const d = [Math.abs(P[v * 3]) - WR[0], P[v * 3 + 1] - WR[1], P[v * 3 + 2] - WR[2]], s = d[0] * h[0] + d[1] * h[1] + d[2] * h[2]; return Math.hypot(d[0] - h[0] * s, d[1] - h[1] * s, d[2] - h[2] * s) < far ? s : -99; };
    const sa = Float32Array.from({ length: nA }, (_, v) => sOf(A.pos, v, 8.5)), sm = Float32Array.from({ length: nM }, (_, v) => sOf(M.pos, v, 1e3));
    const pos = [], map = new Map(), take = (P, v, key, flip) => { let i = map.get(key); if (i === undefined) { i = pos.length / 3; map.set(key, i); pos.push(flip ? -P[v * 3] : P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } return i; };
    const groups = [[], [], []];
    for (let t = 0; t < A.idx.length; t += 3) { const a = A.idx[t], b = A.idx[t + 1], c = A.idx[t + 2]; if (sa[a] < CUT && sa[b] < CUT && sa[c] < CUT) groups[0].push(take(A.pos, a, a), take(A.pos, b, b), take(A.pos, c, c)); }
    for (let t = 0; t < M.idx.length; t += 3) {
      const a = M.idx[t], b = M.idx[t + 1], c = M.idx[t + 2]; if (!(sm[a] >= CUT && sm[b] >= CUT && sm[c] >= CUT)) continue;
      groups[1].push(take(M.pos, a, nA + a), take(M.pos, b, nA + b), take(M.pos, c, nA + c)); groups[2].push(take(M.pos, a, nA + nM + a, 1), take(M.pos, c, nA + nM + c, 1), take(M.pos, b, nA + nM + b, 1));
    }
    /* bords : arêtes d'un seul triangle, enchaînées en boucles */
    const loops = I => {
      const seen = new Map(), key = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
      for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3], k = key(a, b), x = seen.get(k); x ? x.n++ : seen.set(k, { a, b, n: 1 }); }
      const next = new Map(); for (const x of seen.values()) if (x.n === 1) { if (next.has(x.a)) throw new Error('bord'); next.set(x.a, x.b); }
      const out = []; for (const s of next.keys()) { if (out.some(l => l.has(s))) continue; const l = [s], set = new Set(l); let v = next.get(s); while (v !== s) { if (v === undefined || set.has(v)) throw new Error('bord'); l.push(v); set.add(v); v = next.get(v); } l.set = set; l.has = x => set.has(x); out.push(l); }
      return out;
    };
    const idx = groups[0].concat(groups[1], groups[2]), lA = loops(groups[0]), lM = [loops(groups[1]), loops(groups[2])];
    /* deux bords du même côté : on avance autour de l'avant-bras, en reliant à chaque pas le sommet le moins avancé */
    [1, -1].forEach((sg, q) => {
      const La = lA.filter(l => pos[l[0] * 3] * sg > 0), Lb = lM[q]; if (La.length !== 1 || Lb.length !== 1) throw new Error('bord');
      const a = La[0].slice(), b = Lb[0].slice(), ax = [h[0] * sg, h[1], h[2]], e1 = [H.pn[0] * sg, H.pn[1], H.pn[2]], e2 = cross(ax, e1), P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const c = [0, 0, 0]; a.concat(b).forEach(i => P(i).forEach((v, j) => { c[j] += v / (a.length + b.length); }));
      const ang = i => { const p = P(i), d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return Math.atan2(d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2], d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2]); };
      const wrap = x => x - 2 * Math.PI * Math.round(x / (2 * Math.PI)), turn = L => L.reduce((s, v, i) => s + wrap(ang(L[(i + 1) % L.length]) - ang(v)), 0);
      const order = L => { if (turn(L) < 0) L.reverse(); let m = 0; L.forEach((v, i) => { if (ang(v) < ang(L[m])) m = i; }); const R = L.slice(m).concat(L.slice(0, m)), t = [ang(R[0])]; for (let i = 1; i < R.length; i++) t.push(t[i - 1] + ((ang(R[i]) - ang(R[i - 1]) + 4 * Math.PI) % (2 * Math.PI))); return { R, t: i => i < R.length ? t[i] : t[i - R.length] + 2 * Math.PI }; };
      const A2 = order(a), B2 = order(b), nA2 = A2.R.length, nB2 = B2.R.length;
      const tri = (x, y, z) => { const p = P(x), u = P(y), w = P(z), n = cross([u[0] - p[0], u[1] - p[1], u[2] - p[2]], [w[0] - p[0], w[1] - p[1], w[2] - p[2]]), m = [(p[0] + u[0] + w[0]) / 3 - c[0], (p[1] + u[1] + w[1]) / 3 - c[1], (p[2] + u[2] + w[2]) / 3 - c[2]], s = m[0] * ax[0] + m[1] * ax[1] + m[2] * ax[2], r = [m[0] - ax[0] * s, m[1] - ax[1] * s, m[2] - ax[2] * s]; n[0] * r[0] + n[1] * r[1] + n[2] * r[2] < 0 ? idx.push(x, z, y) : idx.push(x, y, z); };
      let i = 0, j = 0;
      while (i < nA2 || j < nB2) { if (j >= nB2 || (i < nA2 && A2.t(i + 1) <= B2.t(j + 1))) { tri(A2.R[i % nA2], A2.R[(i + 1) % nA2], B2.R[j % nB2]); i++; } else { tri(A2.R[i % nA2], B2.R[(j + 1) % nB2], B2.R[j % nB2]); j++; } }
    });
    return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  }
  function geometry(k, cell = 1) {
    volumes(k + "0"); const lean = shape, HD = handOf(lean), nx = Math.ceil(44 / cell) * 2 + 1;
    const { pos, idx } = join(nets(cell, [-(nx - 1) / 2 * cell, -2, -16.5, nx, Math.ceil(185 / cell) + 1, Math.ceil(36 / cell) + 1], true), nets(HC, handBox(HD), false), HD), nV = pos.length / 3, e = 0.3;
    const P = new Float32Array(nV * 3), N = new Float32Array(nV * 3), T = new Float32Array(nV * 3), MB = new Int8Array(nV * 16), own = new Uint8Array(nV), A = new Float32Array(nV), q0 = new Float64Array(16);
    const X = new Uint8Array(nV * 4); /* ombre des creux ; doigt (1 à 5) et avancée le long du doigt, pour le plier */
    const groove = ed => GROOVE * lean.def * Math.exp(-ed * ed / (GW * GW));
    for (let v = 0; v < nV; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], d = field(x, y, z, true); q0.set(QM); A[v] = out[3];
      if (hp && hq < 0.7) { X[v * 4 + 1] = hp.f; X[v * 4 + 2] = Math.round((hp.j + hh + 1) * 60); }
      const ax = axp ? axisOf(axp).slice() : [0, 1, 0]; if (x < 0) ax[0] = -ax[0];
      /* appartenance à chaque muscle : marge (cm) avec le plus proche des autres, positive dans le muscle */
      let lo = 1e3, o = 0, ob = -9; for (let i = 0; i < 16; i++) lo = Math.min(lo, q0[i]);
      for (let i = 0; i < 16; i++) {
        let m; if (lo > 30) m = i ? -CAP : CAP; else { let other = 1e3; for (let j = 0; j < 16; j++) if (j !== i && q0[j] < other) other = q0[j]; m = Math.max(-CAP, Math.min(CAP, other - q0[i])); }
        MB[v * 16 + i] = Math.round(m / CAP * 127); if (m > ob) { ob = m; o = i; }
      }
      own[v] = o;
      /* sillon : entre deux muscles, et sur la ligne médiane du tronc ; moins marqué contre une zone sans muscle */
      const edAt = X => o ? Math.min(out[2], Math.abs(X) * 1.5) : out[2], ed = edAt(x), wt = 1 - 0.6 * Math.max(0, Math.min(1, 0.5 + MB[v * 16] / 127 * CAP / 2));
      const fx = field(x + e, y, z, true), ex = edAt(x + e), fy = field(x, y + e, z, true), ey = edAt(x), fz = field(x, y, z + e, true), ez = edAt(x);
      const nF = norm([fx - d, fy - d, fz - d]), g = isHead(x, y) ? 0 : groove(ed) * wt, gp = -2 * ed / (GW * GW) * g;
      const n = norm([nF[0] + (ex - ed) / e * gp, nF[1] + (ey - ed) / e * gp, nF[2] + (ez - ed) / e * gp]);
      for (let c = 0; c < 3; c++) { P[v * 3 + c] = [x, y, z][c] - nF[c] * (d + g); N[v * 3 + c] = n[c]; }
      /* sens unique pour un même axe (vers le haut, sinon vers l'extérieur) : sinon le motif des fibres se retourne d'un point à l'autre */
      if (ax[1] < -0.05 || (Math.abs(ax[1]) <= 0.05 && ax[0] * Math.sign(x || 1) < 0)) { ax[0] = -ax[0]; ax[1] = -ax[1]; ax[2] = -ax[2]; } T.set(ax, v * 3);
    }
    /* axe des fibres lissé de proche en proche dans un même muscle : pas de cassure là où deux volumes du muscle se rejoignent */
    for (let pass = 0; pass < 6; pass++) {
      const S = T.slice(), add = (i, j) => { if (own[i] !== own[j]) return; const s = T[i * 3] * T[j * 3] + T[i * 3 + 1] * T[j * 3 + 1] + T[i * 3 + 2] * T[j * 3 + 2] < 0 ? -1 : 1; for (let c = 0; c < 3; c++) S[i * 3 + c] += T[j * 3 + c] * s; };
      for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; add(a, b); add(b, a); add(b, c); add(c, b); add(a, c); add(c, a); }
      for (let v = 0; v < nV; v++) { const l = Math.hypot(S[v * 3], S[v * 3 + 1], S[v * 3 + 2]) || 1; for (let c = 0; c < 3; c++) T[v * 3 + c] = S[v * 3 + c] / l; }
    }
    /* ombre douce des creux (aisselles, entre les doigts, sillons) : la silhouette se referme-t-elle au-dessus du point ? */
    for (let v = 0; v < nV; v++) {
      let o = 0, wt = 1; for (let i = 1; i <= 5; i++) { const s = i * 0.8; o += Math.max(0, s - field(P[v * 3] + N[v * 3] * s, P[v * 3 + 1] + N[v * 3 + 1] * s, P[v * 3 + 2] + N[v * 3 + 2] * s)) * wt; wt *= 0.62; }
      X[v * 4] = Math.round(255 * Math.max(0, Math.min(1, 1 - o * 0.2)));
    }
    /* graisse : pour chaque corpulence, on avance le long de la normale jusqu'à sortir de la silhouette ; la marche ne saute jamais un bord */
    const H = new Float32Array(nV * 4), E = new Int8Array(nV * 12), p = [0, 0, 0];
    for (let L = 1; L <= 4; L++) {
      volumes(k + L, true);
      for (let v = 0; v < nV; v++) {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], prev = L > 1 ? H[v * 4 + L - 2] : 0;
        const F = s => field(x + n[0] * s, y + n[1] * s, z + n[2] * s);
        let lim = isHead(x, y) ? 0 : 14;
        /* sous l'aisselle, entre les cuisses et les fesses : jamais plus de la moitié de l'écart avec le membre voisin ; dans un pli, peu */
        if (Math.abs(A[v]) < 12 && y > 95 && y < 150) lim = Math.min(lim, Math.max(0.15, Math.abs(A[v]) * 0.5 - 0.1));
        if (y < 96 && n[0] * x < 0 && Math.abs(n[0]) > 0.3) lim = Math.min(lim, Math.max(0.15, Math.abs(x) - 0.4));
        if (y < 138 && Math.abs(n[1]) > 0.6) lim = Math.min(lim, 2.5);
        /* mains et pieds : la graisse y reste mince */
        if ((A[v] > 0 && y < 96) || y < 13) lim = Math.min(lim, 0.5 + Math.max(0, y - 90) * 0.1);
        let s = 0, d = lim ? F(0) : 1;
        if (d <= 0) { let s0 = 0, d0 = d; while (s < lim) { s = Math.min(lim, s + Math.max(0.15, -d * 0.9)); d = F(s); if (d > 0) { s = s0 + (s - s0) * -d0 / (d - d0); break; } s0 = s; d0 = d; } }
        s = Math.max(prev, Math.min(lim, s)); H[v * 4 + L - 1] = s;
        let m = n; if (s > 0.05 && s < lim - 0.01) { p[0] = x + n[0] * s; p[1] = y + n[1] * s; p[2] = z + n[2] * s; const f0 = field(p[0], p[1], p[2]); m = norm([field(p[0] + e, p[1], p[2]) - f0, field(p[0], p[1] + e, p[2]) - f0, field(p[0], p[1], p[2] + e) - f0]); if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.2) m = n; }
        for (let c = 0; c < 3; c++) E[v * 12 + (L - 1) * 3 + c] = Math.round(m[c] * 127);
      }
    }
    /* triangles de la tête à la fin, pour pouvoir les dessiner seuls ; attache aux os */
    const order = [[], []]; for (let t = 0; t < idx.length; t += 3) order[isHead(P[idx[t] * 3], P[idx[t] * 3 + 1]) ? 1 : 0].push(idx[t], idx[t + 1], idx[t + 2]);
    const I = new Uint32Array(order[0].concat(order[1])), skin = Rig({ dx: lean.dx, kx: lean.kx }).bind(P, I, A);
    return { P, N, T, MB, own, H, E, X, I, B: skin.B, K: skin.K, headAt: order[0].length, headN: order[1].length };
  }
  /* un seul bloc de mémoire : envoyé par le worker sans copie, rangé tel quel dans le cache */
  const LAYOUT = [['P', Float32Array], ['N', Float32Array], ['T', Float32Array], ['MB', Int8Array], ['own', Uint8Array], ['H', Float32Array], ['E', Int8Array], ['X', Uint8Array], ['I', Uint32Array], ['B', Float32Array], ['K', Float32Array]];
  function pack(g) {
    const head = new Uint32Array(3 + LAYOUT.length), off = []; head[0] = 0x53435231; head[1] = g.headAt; head[2] = g.headN; let size = head.byteLength;
    LAYOUT.forEach(([n], i) => { size = Math.ceil(size / 4) * 4; off.push(size); head[3 + i] = g[n].length; size += g[n].byteLength; });
    const buf = new ArrayBuffer(size), u8 = new Uint8Array(buf); u8.set(new Uint8Array(head.buffer));
    LAYOUT.forEach(([n], i) => u8.set(new Uint8Array(g[n].buffer, g[n].byteOffset, g[n].byteLength), off[i])); return buf;
  }
  function unpack(buf) {
    const head = new Uint32Array(buf, 0, 3 + LAYOUT.length); if (head[0] !== 0x53435231) throw new Error('corps');
    const g = { headAt: head[1], headN: head[2] }; let at = head.byteLength;
    LAYOUT.forEach(([k, Ty], i) => { at = Math.ceil(at / 4) * 4; g[k] = new Ty(buf, at, head[3 + i]); at += head[3 + i] * Ty.BYTES_PER_ELEMENT; });
    if (at !== buf.byteLength) throw new Error('corps'); return g;
  }
  /* version du calcul : à changer quand la forme ou ce fichier change, pour ne pas reprendre un ancien corps gardé en cache */
  const GEOV = 4, HERE = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '', GEO = {};
  function geometryOf(k) {
    if (GEO[k]) return GEO[k];
    return (GEO[k] = (async () => {
      const key = new URL(`corps-${k}-${GEOV}.bin`, HERE || location.href).href; let box = null;
      try { box = await caches.open('surchauffe-corps'); const r = await box.match(key); if (r) return unpack(await r.arrayBuffer()); } catch (x) { /* pas de cache : on calcule */ }
      let buf;
      try {
        buf = await new Promise((ok, ko) => { const w = new Worker(new URL('bodyworker.js', HERE)); w.onmessage = e => { w.terminate(); e.data && e.data.byteLength ? ok(e.data) : ko(e.data); }; w.onerror = e => { w.terminate(); ko(e); }; w.postMessage(k); });
      } catch (x) { buf = pack(geometry(k)); }
      try { if (box) { await box.put(key, new Response(buf.slice(0))); for (const r of await box.keys()) if (!r.url.endsWith(`-${GEOV}.bin`)) await box.delete(r); } } catch (x) { /* cache plein : on recalculera */ }
      return unpack(buf);
    })().catch(x => { delete GEO[k]; throw x; }));
  }

  /* ---------- Squelette ----------
     Tubes et boules attachés chacun à un seul os du mouvement. On le voit à travers le corps, en rouge sombre et brouillé. */
  function skeleton(s) {
    const P = [], N = [], B = [], { SH, EL, WR, HA, HIP, KN, AN } = joints(s), W = s.rib, H = s.hip, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), up = (a, d) => a.map((v, i) => v + d[i]);
    const put = (bone, p, n) => { P.push(...p); N.push(...n); B.push(bone); };
    /* side : 0 au centre, sinon dessiné des deux côtés ; l'os de droite porte le numéro suivant */
    const both = (pair, f) => { f((b, p, n) => put(b, p, n)); if (pair) f((b, p, n) => put(b + (b > 3 ? 1 : 0), [-p[0], p[1], p[2]], [-n[0], n[1], n[2]])); };
    const tube = (pair, bone, pts, r0, r1 = r0, S = 6) => both(pair, add => {
      const ring = pts.map((p, i) => { const d = norm(up(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)].map(v => -v))), x = norm(Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), y = cross(d, x), r = r0 + (r1 - r0) * i / (pts.length - 1); return Array.from({ length: S }, (_, k) => { const a = k / S * 2 * Math.PI, n = x.map((v, q) => v * Math.cos(a) + y[q] * Math.sin(a)); return [up(p, n.map(v => v * r)), n]; }); });
      for (let i = 1; i < ring.length; i++) for (let k = 0; k < S; k++) { const a = ring[i - 1][k], b = ring[i - 1][(k + 1) % S], c = ring[i][k], d = ring[i][(k + 1) % S]; [a, b, d, a, d, c].forEach(v => add(bone, v[0], v[1])); }
    });
    const blob = (pair, bone, c, r, S = 10) => both(pair, add => {
      const at = (i, j) => { const a = i / S * Math.PI, b = j / S * 2 * Math.PI, u = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; return [up(c, u.map((v, q) => v * r[q])), norm(u.map((v, q) => v / r[q]))]; };
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1)].forEach(v => add(bone, v[0], v[1]));
    });
    /* crâne : boîte, pommettes, mâchoire ; les orbites sont creusées par le shader */
    blob(0, 3, [0, 171.8, -0.8], [6, 7, 7.4], 14); blob(0, 3, [0, 164.6, 4], [3.6, 3.2, 3.2]); tube(1, 3, [[5.7, 167.6, 0], [5, 166.6, 4], [2.6, 165.8, 6.8]], 0.8); tube(1, 3, [[5.4, 166, -0.8], [5, 161, 0.8], [3, 158.8, 5.2], [0, 158.3, 6.6]], 0.9);
    /* colonne : ses courbures, une apophyse derrière chaque vertèbre */
    for (let i = 0; i < 21; i++) { const y = 99 + i * 2.95, z = -4.2 + (y < 118 ? Math.sin((y - 99) / 19 * Math.PI) * 1.4 : y < 148 ? -Math.sin((y - 118) / 30 * Math.PI) * 2.6 : (y - 148) * 0.2), r = 2.3 - i * 0.045, b = y < 110 ? 1 : y < 148 ? 2 : 3; blob(0, b, [0, y, z], [r, 1.15, r * 0.8], 6); tube(0, b, [[0, y, z - r * 0.6], [0, y - 1.4, z - r * 0.6 - 2.6]], 0.45, 0.3, 4); }
    /* côtes : dix paires qui descendent vers l'avant ; les trois dernières s'arrêtent avant le sternum */
    [7.2, 10.2, 12, 13, 13.6, 13.9, 13.8, 13.2, 12.2, 10.8].forEach((w, i) => { const y = 146 - i * 3.3, d = 5.2 + Math.min(3.2, i * 0.9), end = i < 7 ? 1 : 0.86 - (i - 7) * 0.1; tube(1, 2, Array.from({ length: 12 }, (_, k) => { const u = k / 11 * end, a = -Math.PI / 2 + u * Math.PI; return [Math.max(1.4, w * W * Math.cos(a)), y - (4.5 + i * 0.75) * u * u, -1.2 + d * Math.sin(a) * (a > 0 ? 1.05 : 0.9)]; }), 0.62, 0.5, 5); });
    blob(0, 2, [0, 133.5, 6.2], [1.6, 8.6, 0.7]); tube(1, 2, [[1.4, 145.6, 4.8], [7 * W, 147, 3.4], [SH[0] - 1.4, 146, -1]], 0.75);
    blob(1, 2, [SH[0] - 7.6, 137, -8.2 * (W + 1) / 2], [3.8, 7, 0.7]); tube(1, 2, [[SH[0] - 11, 141, -8], [SH[0] - 1, 146, -3.4]], 0.8, 0.6);
    /* bassin */
    blob(0, 0, [0, 95.5, -5.8], [3.4, 5.6, 1.4]); tube(1, 0, [[2.6, 99, -6], [7.2 * H, 102.6, -5], [11.4 * H, 101.6, -0.6], [11.2 * H, 97.6, 4], [7.4 * H, 92, 4.6], [3, 87, 5], [0.4, 86.6, 5.2]], 1.1, 0.9); blob(1, 0, [7.6 * H, 97, -1.4], [4.2, 4.8, 1.2]); tube(1, 0, [[8, 90.5, -1.6], [5.6, 83, -2.6], [2.6, 83.4, 2], [0.8, 86.4, 4.8]], 1, 0.8);
    /* jambes */
    const KU = up(KN, [0, 3, 0]), KD = up(KN, [0, -3.4, 0]); blob(1, 10, HIP, [2.3, 2.3, 2.3], 8); tube(1, 10, [HIP, [HIP[0] + 4.2, 87, -0.6], mix([HIP[0] + 3.6, 84, -0.4], KU, 0.25), KU], 1.5, 1.25); blob(1, 10, up(KU, [1.9, -0.8, -0.6]), [1.9, 2.2, 2.7], 7); blob(1, 10, up(KU, [-1.9, -0.8, -0.6]), [1.9, 2.2, 2.7], 7); blob(1, 10, up(KN, [0, 1, 3.4]), [1.7, 2, 0.9], 7);
    blob(1, 12, KD, [3.6, 1.6, 2.6], 8); tube(1, 12, [KD, mix(KD, AN, 0.5), AN], 1.4, 1.05); tube(1, 12, [up(KD, [2.7, -1.5, -1.2]), mix(up(KD, [2.9, 0, -1.4]), up(AN, [2.2, 0, 0]), 0.5), up(AN, [2.1, -1, 0])], 0.6);
    blob(1, 14, up(AN, [0, -4.4, -3.4]), [1.8, 2.2, 3], 7); for (let k = 0; k < 5; k++) tube(1, 14, [up(AN, [0.2, -2.6, 1]), up(AN, [-1.4 + k * 1.2, -5.6, 8]), up(AN, [-1.6 + k * 1.6, -7.2, 15.4 - k * 0.9])], 0.65, 0.35, 5);
    /* bras */
    blob(1, 4, up(SH, [0.4, 0.4, 0]), [2.2, 2.2, 2.2], 8); tube(1, 4, [SH, mix(SH, EL, 0.5), EL], 1.3, 1.05); blob(1, 4, EL, [2.1, 1.3, 1.3], 7);
    tube(1, 6, [up(EL, [1, -1, 0]), up(WR, [0.9, 0, 0.8])], 0.75, 0.6); tube(1, 6, [up(EL, [-1, -0.6, -0.4]), up(WR, [-0.9, 0, -0.6])], 0.6, 0.75);
    const hd = norm(up(HA, WR.map(v => -v))), hp = (a, side, out) => [WR[0] + hd[0] * a + out, WR[1] + hd[1] * a, WR[2] + hd[2] * a + side]; blob(1, 8, hp(2.2, 0, 0), [1.1, 1.5, 1.9], 6);
    for (let k = 0; k < 4; k++) tube(1, 8, [hp(2.4, (k - 1.5) * 0.7, 0), hp(9, (k - 1.5) * 1.6, 0.2), hp(16.5 - Math.abs(k - 1.4) * 1.1, (k - 1.5) * 1.9, -0.2)], 0.55, 0.35, 5); tube(1, 8, [hp(2, 1, 0), hp(6, 4.4, -0.6), hp(10, 6, -0.8)], 0.55, 0.4, 5);
    return { P: new Float32Array(P), N: new Float32Array(N), B: new Float32Array(B), n: B.length };
  }

  /* ---------- Cœur et vaisseaux ----------
     Tubes souples : chaque point suit son os, le vaisseau se plie donc avec l'articulation. D : distance au cœur en cm,
     pour que l'onde de pouls voyage ; -1 pour le cœur, plus de 500 pour une veine (le flux y revient vers le cœur). */
  function vessels(s) {
    const P = [], N = [], B = [], D = [], { SH, EL, WR, HA, KN, AN } = joints(s), W = s.rib, H = s.hip, add = (a, b) => a.map((v, i) => v + b[i]), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sub = (a, b) => a.map((v, i) => v - b[i]), VEIN = 500, S = 5;
    const core = y => y < 97 ? 0 : y < 110 ? 1 : y < 149 ? 2 : 3;
    /* pts : [point, os (sinon déduit de la hauteur)] ; renvoie les points adoucis { p, b, d } */
    const line = (pts, d0, vein) => {
      const l = pts.map(q => Array.isArray(q[0]) ? { p: q[0], b: q[1] } : { p: q, b: core(q[1]) }), out = []; let d = d0;
      for (let i = 0; i < l.length - 1; i++) { const a = l[Math.max(0, i - 1)].p, b = l[i].p, c = l[i + 1].p, e = l[Math.min(l.length - 1, i + 2)].p, n = Math.max(2, Math.round(Math.hypot(...sub(c, b)) / 2.6)); for (let k = i ? 1 : 0; k <= n; k++) { const u = k / n, u2 = u * u, u3 = u2 * u; out.push({ p: b.map((v, q) => 0.5 * (2 * v + (c[q] - a[q]) * u + (2 * a[q] - 5 * v + 4 * c[q] - e[q]) * u2 + (3 * v - a[q] - 3 * c[q] + e[q]) * u3)), b: u < 0.5 ? l[i].b : l[i + 1].b }); } }
      out.forEach((q, i) => { if (i) d += Math.hypot(...sub(q.p, out[i - 1].p)); q.d = d + (vein ? VEIN : 0); }); return out;
    };
    const draw = (pair, l, r0, r1) => {
      const ring = l.map((q, i) => { const d = norm(sub(l[Math.min(l.length - 1, i + 1)].p, l[Math.max(0, i - 1)].p)), x = norm(Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), y = cross(d, x), r = r0 + (r1 - r0) * i / (l.length - 1); return Array.from({ length: S }, (_, k) => { const a = k / S * 2 * Math.PI, n = x.map((v, j) => v * Math.cos(a) + y[j] * Math.sin(a)); return [add(q.p, n.map(v => v * r)), n, q]; }); });
      for (let i = 1; i < ring.length; i++) for (let k = 0; k < S; k++) { const a = ring[i - 1][k], b = ring[i - 1][(k + 1) % S], c = ring[i][k], d = ring[i][(k + 1) % S]; [a, b, d, a, d, c].forEach(([p, n, q]) => { P.push(...p); N.push(...n); B.push(q.b); D.push(q.d); if (pair) { P.push(-p[0], p[1], p[2]); N.push(-n[0], n[1], n[2]); B.push(q.b > 3 ? q.b + 1 : q.b); D.push(q.d); } }); }
      return l;
    };
    /* les deux côtés sont rangés point par point : on remet chaque triangle en ordre à la fin */
    const tidy = (from, pair) => { if (!pair) return; const n = P.length / 3 - from, take = (A, w) => { const x = A.slice(from * w), y = []; for (let i = 0; i < n; i += 6) for (const o of [0, 2, 4, 1, 3, 5]) for (let j = 0; j < w; j++) y.push(x[(i + o) * w + j]); A.length = from * w; for (const v of y) A.push(v); }; take(P, 3); take(N, 3); take(B, 1); take(D, 1); };
    const tube = (pair, pts, r0, r1, d0, vein) => { const from = P.length / 3, l = draw(pair, line(pts, d0, vein), r0, r1); tidy(from, pair); return l; };
    /* petites branches le long d'un vaisseau, qui tournent autour de lui et s'affinent */
    let turn = 0; const twigs = (pair, l, every, len, r = 0.26) => { for (let i = every; i < l.length - 1; i += every) { const q = l[i], d = norm(sub(l[i + 1].p, l[i - 1].p)), x = norm(Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), y = cross(d, x), a = turn += 2.4, o = x.map((v, j) => v * Math.cos(a) + y[j] * Math.sin(a)), at = (k, f) => add(q.p, o.map((v, j) => v * len * k + d[j] * len * f)); tube(pair, [[q.p, q.b], [at(0.45, 0.35), q.b], [at(0.8, 1.05), q.b], [at(0.7, 1.7), q.b]], r, 0.08, q.d % VEIN, q.d >= VEIN); } };
    const blob = (c, r) => { const n = 12, at = (i, j) => { const a = i / n * Math.PI, b = j / n * 2 * Math.PI, u = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; return [add(c, u.map((v, q) => v * r[q])), norm(u.map((v, q) => v / r[q]))]; }; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1)].forEach(([p, m]) => { P.push(...p); N.push(...m); B.push(2); D.push(-1); }); };
    /* cœur : penché vers la gauche du personnage, entre les poumons */
    blob([1.5, 129.6, 2], [3.7, 4.2, 3.2]); blob([3.2, 126.6, 2.9], [2.7, 3.2, 2.5]); blob([-1.4, 131.8, 1.2], [2.3, 2.5, 2.1]);
    /* aorte : crosse, puis descente devant la colonne jusqu'au nombril ; veine cave à côté */
    const aorta = tube(0, [[0.6, 132.5, 1.8], [-0.9, 137.6, 1.5], [0.1, 141.4, -0.2], [1.9, 140.4, -2.3], [1.8, 134, -3], [1.4, 123, -2.4], [0.9, 111, -1.2], [0.6, 104, -1.4], [0.3, 99.4, -2.2]], 1.15, 0.85, 0), low = aorta[aorta.length - 1].d;
    tube(0, [[-1.8, 131, 0.8], [-2.1, 121, -1.4], [-1.8, 109, -1.2], [-1.3, 103, -1.8], [-0.4, 98.8, -2.8]], 0.85, 0.7, 4, 1); tube(1, [[-0.9, 133, 1], [1.6, 141.6, 0.8], [3.4, 146, 1.2], [4.4, 152, 0.2], [4.6, 161, -1.4]], 0.6, 0.35, 4, 1);
    /* poumons : un petit arbre de chaque côté */
    const lung = tube(1, [[0.8, 134, 0.6], [4.4, 136.2, -0.2], [7.6 * W, 138, -1.2], [8.6 * W, 141.6, -1.6]], 0.6, 0.15, 6); twigs(1, lung, 2, 3); const lungB = tube(1, [[2.6, 135.2, 0.2], [6.4 * W, 132.6, 0.4], [8.6 * W, 127.6, 0.2], [9.2 * W, 122.6, -0.4]], 0.5, 0.15, 9); twigs(1, lungB, 2, 3);
    /* reins et ventre */
    tube(1, [[0.8, 108.6, -1.4], [4, 108, -2.4], [6.4 * W, 106.4, -3]], 0.5, 0.2, 30); [[0.9, 111.6, -1], [0.7, 105.4, -1]].forEach((o, i) => twigs(1, tube(1, [o, [2.4, o[1] - 1.6, 2.4], [4.8 * W, o[1] - 4.2, 3.6], [4.2, o[1] - 8, 3.4]], 0.38, 0.12, 28 + i * 6), 2, 2));
    /* entre les côtes */
    [138, 131, 124].forEach((y, i) => tube(1, [[1.6, y, -3], [6.4 * W, y + 0.6, -6.2], [11.6 * W, y - 1, -2.6], [12.4 * W, y - 3, 2]], 0.24, 0.1, 12 + i * 7));
    /* tête : carotides, visage et tempes */
    const neck = tube(1, [[0.5, 141.4, -0.3], [2.4, 145.4, 0.6], [3.3, 151, 0.9], [3.6, 158.6, 0.6]], 0.6, 0.48, 10); twigs(1, tube(1, [[3.6, 158.6, 0.6], [3, 165, -1], [3.6, 171, -2.2], [1.8, 175.6, 0.6]], 0.42, 0.12, 30), 3, 2.4, 0.2);
    twigs(1, tube(1, [[3.6, 158.6, 0.6], [5.7, 164, 1.6], [5.9, 170.6, 1.6], [4, 175.6, 1.6]], 0.36, 0.12, 30), 3, 2, 0.18); tube(1, [[3.6, 159, 0.8], [4.6, 160.6, 4.6], [2.5, 164.4, 7]], 0.28, 0.1, 31);
    /* bras : une artère du côté interne, deux dans l'avant-bras, une veine sous la peau */
    const hd = norm(sub(HA, WR)), hp = (a, side, out) => [WR[0] + hd[0] * a + out, WR[1] + hd[1] * a, WR[2] + hd[2] * a + side];
    const arm = tube(1, [[0.7, 141.4, -0.5], [5.4, 145.2, 0.4], [10.6, 145, 1], [[SH[0] - 3.2, 142.4, 1.2], 2], [[SH[0] - 1, 136.6, 1.2], 4], [add(mix(SH, EL, 0.55), [-1.9, 0, 1.2]), 4], [add(EL, [-0.9, 2, 1.8]), 4], [add(EL, [-0.5, -1.6, 1.7]), 6]], 0.68, 0.46, 9), eb = arm[arm.length - 1].d; twigs(1, arm, 5, 2.2);
    const rad = tube(1, [[add(EL, [-0.5, -1.6, 1.7]), 6], [add(mix(EL, WR, 0.45), [1.5, 0, 1.9]), 6], [add(WR, [1.2, 1.6, 1.4]), 6], [hp(3, 1.6, 0.5), 8]], 0.42, 0.3, eb), uln = tube(1, [[add(EL, [-0.5, -1.6, 1.7]), 6], [add(mix(EL, WR, 0.4), [-1.9, 0, 0.6]), 6], [add(WR, [-1.1, 1.6, -0.4]), 6], [hp(3, -1.6, -0.2), 8]], 0.4, 0.28, eb), wr = rad[rad.length - 1].d; twigs(1, rad, 4, 1.9); twigs(1, uln, 4, 1.9);
    tube(1, [[hp(3, 1.6, 0.5), 8], [hp(6, 0.6, 0.4), 8], [hp(6, -0.8, 0.3), 8], [hp(3, -1.6, -0.2), 8]], 0.24, 0.24, wr); for (let k = 0; k < 4; k++) tube(1, [[hp(5.4, (k - 1.5) * 0.9, 0.4), 8], [hp(9.4, (k - 1.5) * 1.7, 0.5), 8], [hp(15.6 - Math.abs(k - 1.4), (k - 1.5) * 1.9, 0.1), 8]], 0.2, 0.08, wr + 3); tube(1, [[hp(3, 1.6, 0.5), 8], [hp(6, 4.4, -0.2), 8], [hp(9.4, 5.8, -0.5), 8]], 0.2, 0.09, wr);
    tube(1, [[[SH[0] - 4.4, 143.6, 3.2], 2], [add(mix(SH, EL, 0.25), [1.8, 0, 3]), 4], [add(mix(SH, EL, 0.75), [1.9, 0, 2.4]), 4], [add(EL, [1.4, 0, 2.3]), 4], [add(mix(EL, WR, 0.4), [2.2, 0, 0.4]), 6], [add(WR, [1.8, 0, -0.2]), 6], [hp(5, 0, 1), 8]], 0.36, 0.2, 20, 1);
    /* jambes : fémorale, derrière le genou, puis devant et derrière le tibia ; grande veine à l'intérieur */
    const leg = tube(1, [[[0.3, 99.4, -2.2], 1], [3.4 * H, 95, -0.4], [6.4 * H, 90.4, 2.6], [[8, 84.6, 3.8], 10], [[7.6, 74, 2.8], 10], [[7.9, 62, 0.4], 10], [[KN[0] - 1, 53.4, -2.4], 10], [add(KN, [-0.4, -3, -3.4]), 12]], 0.86, 0.58, low), kn = leg[leg.length - 1].d; twigs(1, leg.slice(8), 3, 3.2, 0.3);
    twigs(1, tube(1, [[[8, 85, 3.6], 10], [[11.8, 78, 2.6], 10], [[12.6, 66, 2], 10], [[12.2, 56, 1.6], 10]], 0.42, 0.12, low + 18), 3, 2.8);
    const back = tube(1, [[add(KN, [-0.4, -3, -3.4]), 12], [add(mix(KN, AN, 0.35), [-0.6, 0, -3.2]), 12], [add(mix(KN, AN, 0.75), [-1.3, 0, -1.8]), 12], [add(AN, [-1.9, 1.4, -1.2]), 12], [add(AN, [-1.4, -4.4, 1.6]), 14], [add(AN, [-0.8, -6.6, 8]), 14]], 0.46, 0.2, kn), front = tube(1, [[add(KN, [-0.4, -3, -3.4]), 12], [add(KN, [1.7, -7, 0]), 12], [add(mix(KN, AN, 0.5), [1.8, 0, 1.4]), 12], [add(AN, [0.5, 2, 2.4]), 12], [add(AN, [0.5, -2.8, 5.4]), 14], [add(AN, [0.2, -5, 9]), 14]], 0.42, 0.22, kn), an = front[front.length - 1].d; twigs(1, back, 3, 2.5); twigs(1, front, 4, 2);
    for (let k = 0; k < 5; k++) tube(1, [[add(AN, [0.2, -5, 9]), 14], [add(AN, [-1.4 + k * 1.2, -6, 11.6]), 14], [add(AN, [-1.6 + k * 1.6, -7, 15.2 - k * 0.8]), 14]], 0.2, 0.08, an);
    twigs(1, tube(1, [[[6.6, 88, 4], 10], [[5.4, 76, 3.2], 10], [[6, 62, 0.8], 10], [add(KN, [-4, 0, -0.8]), 10], [add(mix(KN, AN, 0.3), [-3.6, 0, 0.4]), 12], [add(mix(KN, AN, 0.8), [-2.4, 0, 1]), 12], [add(AN, [-2.2, -1, 1.6]), 12], [add(AN, [-1.8, -4.6, 8]), 14]], 0.4, 0.2, low + 14, 1), 6, 2.2, 0.2);
    return { P: new Float32Array(P), N: new Float32Array(N), B: new Float32Array(B), D: new Float32Array(D), n: B.length };
  }

  /* ---------- 3. Affichage : un hologramme qui évolue ----------
     uTier va de 0 (niveau 1) à 6 (niveau 31 et plus), sans à-coups entre les niveaux. Ce qui s'ajoute :
     0 signal instable ; 1 circuits entre les muscles ; 2 courant dans les circuits ; 3 halo et premier anneau ;
     4 réacteur dans la poitrine et particules ; 5 plasma sur la peau ; 6 couronne dorée.
     uGrow gonfle chaque muscle selon son propre niveau. */
  const COMMON = `#version 300 es
  precision highp float;
  uniform float uT; uniform float uTier; uniform float uBurst;
  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
  /* pow() d'un nombre négatif n'a pas de résultat défini : correct sur PC, il fait disparaître des morceaux sur iPhone */
  float sq(float x){ return x*x; }
  float on(float t){ return smoothstep(t-.15,t+.75,uTier); } /* apparition progressive d'un effet */
  vec3 iceOf(){ return mix(vec3(.44,.66,.94),vec3(.60,.90,1.),clamp(uTier/5.,0.,1.)); }
  vec3 gold(){ return vec3(1.,.78,.42); }
  `;
  const VS = COMMON + `
  in vec3 aP; in vec3 aN; in vec3 aT; in vec4 aM0; in vec4 aM1; in vec4 aM2; in vec4 aM3; in vec4 aB; in vec4 aW; in vec4 aE; in vec4 aX;
  uniform mat4 uBones[16]; uniform mat4 uVP; uniform mat3 uR; uniform float uGrow[16]; uniform float uShell; uniform float uStill; uniform float uBreath; uniform float uGhost; uniform float uCalm; uniform float uLayer;
  uniform vec3 uFJ[20]; uniform vec2 uGrip;
  out float vHead; out vec3 vW; out vec3 vN; out vec3 vO; out vec3 vP; out vec3 vV; out vec4 vM0; out vec4 vM1; out vec4 vM2; out vec4 vM3; out vec3 vT; out float vTh; out float vAO; out vec3 vTw;
  vec4 g4(int i){ return vec4(uGrow[i],uGrow[i+1],uGrow[i+2],uGrow[i+3]); }
  vec3 turn(vec3 v,vec3 a,float t){ float c=cos(t),s=sin(t); return v*c+cross(a,v)*s+a*dot(a,v)*(1.-c); }
  /* flexion ajoutée à chaque articulation (base, milieu, bout) pour serrer le poing, ou retirée pour tendre les doigts ; le pouce à part */
  const vec3 CF=vec3(1.2,1.4,.8), CT=vec3(.25,.45,.6), OF=vec3(.21,.38,.23), OT=vec3(.1,.15,.2);
  void main(){ vP=aP; vM0=aM0*3.; vM1=aM1*3.; vM2=aM2*3.; vM3=aM3*3.; vAO=aX.x/255.;
    mat4 K=uBones[int(aB.x+.5)]*aW.x+uBones[int(aB.y+.5)]*aW.y+uBones[int(aB.z+.5)]*aW.z+uBones[int(aB.w+.5)]*aW.w;
    /* doigts : chaque phalange tourne autour de son articulation, de la dernière à la première (côté x > 0, puis en miroir) */
    vec3 P0=aP, N0=aN, E0=aE.xyz;
    if(aX.y>.5){ int f=int(aX.y+.5)-1; float t=aX.z/60.-1., gr=aP.x<0.?uGrip.y:uGrip.x; vec3 m=vec3(aP.x<0.?-1.:1.,1.,1.), A=uFJ[f*4+3]; P0*=m; N0*=m; E0*=m;
      for(int j=2;j>=0;j--){ float a=gr*(gr>0.?(f==4?CT[j]:CF[j]):(f==4?OT[j]:OF[j]))*smoothstep(float(j)-.05,float(j)+.35,t); vec3 J=uFJ[f*4+j]; P0=J+turn(P0-J,A,a); N0=turn(N0,A,a); E0=turn(E0,A,a); }
      P0*=m; N0*=m; E0*=m; }
    /* uLayer : 0 la couche des muscles, 1 la peau, posée par-dessus à l'épaisseur de graisse aE.w */
    vec3 n=normalize(mix(N0,E0,uLayer)); vO=n; vN=uR*normalize(mat3(K)*n); vTw=uR*(mat3(K)*aT);
    /* tête brouillée : en gros blocs, sans visage, avec des tranches qui glissent ; parfois le signal saute */
    float hd=smoothstep(155.5,160.,aP.y)*step(abs(aP.x),13.), tk=uStill>.5?3.:mod(floor(uT*8.),97.), row=floor(aP.y/2.6), jolt=uStill>.5?.25:smoothstep(.60,.78,noise(vec2(uT*.9,7.)))*(1.-uCalm);
    float slip=(hash(vec2(row,tk+uGhost*5.))-.5)*step(.74-.5*jolt,hash(vec2(tk*1.3+uGhost,row)));
    vec3 q=mix(P0,(floor(aP/2.6)+.5)*2.6,hd*.86); q.x+=hd*slip*(4.+5.*jolt)*(1.-.6*uCalm); vHead=hd;
    /* déchirure du signal : de loin en loin, des tranches du corps glissent un instant de côté */
    float tk2=floor(uT*14.), tear=uStill>.5?0.:smoothstep(.8,.88,noise(vec2(uT*.45,41.)))*(1.-.8*uCalm), rw=floor(aP.y/4.5+hash(vec2(tk2,3.))*3.);
    q.x+=(hash(vec2(rw,tk2))-.5)*step(.62,hash(vec2(tk2*.7,rw)))*tear*3.2*(1.-hd);
    float chest=exp(-sq((aP.y-128.)/13.))*step(abs(aP.x),17.);
    /* chaque muscle gonfle selon son niveau, surtout en son centre */
    float grow=dot(g4(0),smoothstep(.1,3.,vM0))+dot(g4(4),smoothstep(.1,3.,vM1))+dot(g4(8),smoothstep(.1,3.,vM2))+dot(g4(12),smoothstep(.1,3.,vM3));
    vTh=aE.w*uLayer; float th=uLayer>0.?max(aE.w,.16)*uLayer:0.;
    vec3 p=(K*vec4(q+N0*((grow+uBreath*chest)*(1.-hd)+uShell+th),1.)).xyz;
    vec3 w=uR*(p-vec3(0.,90.,0.)); vW=w; vV=normalize(vec3(0.,0.,520.)-w);
    vT=aT; gl_Position=uVP*vec4(p,1.);
    gl_Position.x+=uGhost*(.008+.02*jolt)*gl_Position.w*uVP[1][1]*.16; }`;
  const FS = COMMON + `
  in vec3 vN; in vec3 vO; in vec3 vP; in vec3 vV; in vec4 vM0; in vec4 vM1; in vec4 vM2; in vec4 vM3; in vec3 vT; in float vTh; in float vHead; in vec3 vW; in float vAO; in vec3 vTw;
  uniform float uHeat[16]; uniform float uSel[16]; uniform float uScan; uniform float uRing; uniform float uGhost; uniform float uPulse; uniform float uPass; uniform float uStill; uniform float uForm; uniform float uDef; uniform float uWear; uniform float uSkin; out vec4 o;
  vec3 ramp(float h){ vec3 a=vec3(.30,.16,.86), b=vec3(.86,.11,.50), c=vec3(1.,.36,.12), d=vec3(1.,.70,.30);
    return h<.4?mix(a,b,h/.4):h<.75?mix(b,c,(h-.4)/.35):mix(c,d,(h-.75)/.25); }
  /* bruit projeté sur trois plans selon l'orientation de la surface : pas d'étirement sur les bras ni les jambes */
  float tri(vec3 p,vec3 n,float s){ vec3 w=abs(n); w/=w.x+w.y+w.z+1e-4; return noise(p.yz*s)*w.x+noise(p.xz*s+7.1)*w.y+noise(p.xy*s+3.7)*w.z; }
  /* tenue : distance au bord du short (et du haut), négative dessous */
  float cloth(vec3 P){ float ax=abs(P.x), leg=max(P.y-101.+ax*.12,64.-P.y), top=max(max(P.y-139.+sq(max(0.,ax-4.)*.36)*-1.+sq(max(0.,4.-ax))*.12,118.-P.y),ax-15.5); return ax>25.?9.:uWear>1.5?min(leg,top):leg; }
  void main(){
    /* dissolution : le corps se défait en petits blocs, de haut en bas, et se reforme en sens inverse */
    vec3 bk=floor(vP*.7); float fr=uForm*1.16-(clamp((vW.y+90.)/190.,0.,1.)*.4+hash(bk.xy+bk.z*5.7)*.6); if(uForm<1.&&fr<0.) discard; float melt=uForm<1.?exp(-fr*9.):0.;
    vec3 N=normalize(vN);
    /* facettes plates sur la tête : aucun trait de visage */
    float hd=smoothstep(.35,.65,vHead), tk=uStill>.5?3.:mod(floor(uT*8.),97.); if(hd>0.){ vec3 F=cross(dFdx(vW),dFdy(vW)); float L=length(F); if(L>1e-7){ F/=L; if(dot(F,vV)<0.) F=-F; N=normalize(mix(N,F,hd)); } }
    vec3 cell=floor(vP/2.6); float h1=hash(cell.xy+cell.z*7.3), h2=hash(vec2(h1*91.,floor(tk*.5))), hole=step(.90,h2)*hd;
    if(uPass>2.5&&uPass<3.5){ /* images fantômes décalées de la tête */
      if(vHead<.5) discard; float g=pow(1.-abs(dot(N,normalize(vV))),1.2); o=vec4((uGhost>0.?vec3(.10,.62,.86):vec3(.42,.20,.86))*(.12+.5*g)*step(h2,.8),0.); return; }
    vec3 V=normalize(vV); float f=clamp(abs(dot(N,V)),0.,1.), rim=pow(1.-f,2.4);
    vec3 ice=iceOf(), edgeC=mix(ice,gold(),on(5.6)*.75);
    if(uPass>.5&&uPass<1.5&&hole>.5) discard;
    float y=vP.y*.42, l=abs(fract(y)-.5)/max(fwidth(y),.0001), line=(1.-clamp(l,0.,1.))*smoothstep(.9,.25,fwidth(y))*(uStill>.5?1.:.72+.56*noise(vec2(floor(y)*1.7,uT*3.)));
    float ao=mix(.32,1.,vAO), hgt=vW.y+90., under=max(-N.y,0.)*exp(-hgt/42.)+.5*exp(-hgt/11.); /* ombre des creux ; lumière du projecteur, depuis le socle */
    if(uPass<.5){ /* face cachée, vue à travers le corps */
      o=vec4(ice*(line*.10+rim*.16+.012),0.); return; }
    if(uPass>1.5&&uPass<2.5){ /* halo : une enveloppe un peu plus grande que le corps */
      float wisp=noise(vec2(atan(vP.x,vP.z)*3.,vP.y*.07-uT*.8)); float a=pow(1.-f,1.4)*(.10+.55*on(4.6)*wisp+.5*on(5.6)*wisp);
      o=vec4(mix(ice,gold(),on(5.6)*.8)*a*on(2.7)*(.35+.65*wisp),0.); return; }
    vec3 L1=normalize(vec3(-.45,.6,.7)); float dl=dot(N,L1), key=max(dl,0.), wrap=max((dl+.4)/1.4,0.), side=max(dot(N,normalize(vec3(.9,.15,.1))),0.);
    float ww=hd>.5?9.:cloth(vP), worn=smoothstep(.25,-.25,ww), hem=exp(-ww*ww*7.);
    if(uPass>3.5){ /* peau et graisse : une enveloppe laiteuse, plus dense là où la couche est épaisse, avec le grain des lobes de graisse */
      float dens=smoothstep(.25,4.5,vTh), lob=tri(vP,vO,.95); lob=1.-abs(lob*2.-1.); lob*=lob;
      float sh=pow(max(dot(reflect(-L1,N),V),0.),44.); vec3 pearl=mix(ice,vec3(.80,.90,1.),.35);
      vec3 c=pearl*(.012+(.04*wrap+.12*dens*(.5+.5*lob)*wrap)*mix(.45,1.,vAO)+.50*rim*(.5+.5*dens))+pearl*line*(.03+.08*rim)+vec3(.9,.96,1.)*sh*(.12+.16*dens)*vAO+ice*under*.12;
      float a=(.025+.24*dens*(.7+.3*lob))*(1.-.45*rim)+.20*rim;
      c=mix(c,vec3(.010,.022,.045)+ice*(.06*key+.03*step(.5,fract((vP.y+vP.x)*.8))),worn); a=mix(a,.64,worn); c+=ice*hem*.16;
      float s=abs(vP.y-uScan); c+=ice*exp(-s*s*.35)*.5+mix(ice,vec3(.85,.95,1.),.4)*melt*.6;
      o=vec4(c,a)*uSkin; return; }
    /* muscle de ce point et son voisin : les marges sont lissées d'un sommet à l'autre, la limite tombe donc entre deux pixels, sans marches */
    float m[16]; m[0]=vM0.x; m[1]=vM0.y; m[2]=vM0.z; m[3]=vM0.w; m[4]=vM1.x; m[5]=vM1.y; m[6]=vM1.z; m[7]=vM1.w; m[8]=vM2.x; m[9]=vM2.y; m[10]=vM2.z; m[11]=vM2.w; m[12]=vM3.x; m[13]=vM3.y; m[14]=vM3.z; m[15]=vM3.w;
    int ia=0, ib=0; float ma=-9., mb=-9.;
    for(int i=0;i<16;i++){ float v=m[i]; if(v>ma){ mb=ma; ib=ia; ma=v; ia=i; } else if(v>mb){ mb=v; ib=i; } }
    float sd=(ma-mb)*.5, cov=clamp(.5+sd/max(fwidth(sd)*1.5,1e-4),0.,1.);
    float h=clamp(mix(uHeat[ib],uHeat[ia],cov),0.,1.), sel=mix(uSel[ib],uSel[ia],cov), mus=mix(ib>0?1.:0.,ia>0?1.:0.,cov);
    float ed=min(sd,abs(vP.x)*1.5+(1.-mus)*9.); /* distance à la limite entre muscles, et à la ligne médiane du corps */
    float seam=mix(1.,smoothstep(.12,1.2,ed),min(1.,uDef*.8)), fill=smoothstep(.25,.85,ed);
    /* fibres : un motif tiré dans le sens du muscle (brins parallèles, coupe en alvéoles aux extrémités), effacé avant de devenir plus fin qu'un pixel */
    vec3 FA=normalize(vT), E1=normalize(cross(FA,abs(FA.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))), E2=cross(FA,E1);
    vec2 fq=vec2(dot(vP,E1),dot(vP,E2))*2.2; float fn=noise(fq)*.62+noise(fq*2.17+3.1)*.38, fk=1.-abs(fn*2.-1.), fw=length(fwidth(fq));
    float fib=smoothstep(.62,.92,fk)*smoothstep(.9,.35,fw)*mus*smoothstep(.1,.9,ed);
    float spec=pow(max(dot(reflect(-L1,N),V),0.),26.)*(.7+.3*fib);
    float solid=.70; /* part opaque : le reste laisse voir l'arrière */
    vec3 col=vec3(.008,.018,.040)+(vec3(.030,.085,.175)*(.20+.80*wrap)+ice*(.36*key*key*key+.09*side))*mix(.40,1.,seam)*mix(.70,1.,mus)*(1.-.26*fib)*ao+ice*spec*.30*seam*vAO;
    float out1=1.-.6*uSkin; /* sous la peau, les effets de surface s'atténuent */
    /* reflet soyeux qui court le long des fibres, et lumière du socle */
    vec3 Hh=normalize(L1+V); float th=dot(normalize(vTw),Hh), an=pow(sqrt(max(0.,1.-th*th)),70.)*mus*seam*vAO; col+=mix(ice,vec3(.85,.95,1.),.3)*an*.16*out1+ice*under*.30*ao;
    col+=ice*line*(.05+.15*key+.30*rim)*out1;
    /* trame verticale fine */
    float gx=vP.x*.42, gl=(1.-clamp(abs(fract(gx)-.5)/max(fwidth(gx),.0001),0.,1.))*smoothstep(.5,.15,fwidth(gx)); col+=ice*gl*.10*on(1.7)*out1;
    /* circuits le long des limites musculaires, puis courant qui y circule */
    float vein=exp(-ed*ed*9.)*mus*mix(.35,1.,uDef), flow=pow(.5+.5*sin(vP.y*.20-uT*(1.6+uTier*.5)),6.);
    col+=edgeC*vein*(.30*on(.6)+on(1.6)*(.25+1.25*flow)*(.7+uTier*.12));
    /* plasma : filaments qui remontent sur la peau */
    float pl=noise(vec2(atan(vP.x,vP.z)*4.+noise(vP.xy*.06+uT*.2)*3.,vP.y*.11-uT*.55)); pl=pow(1.-abs(pl*2.-1.),9.);
    col+=mix(ice,gold(),on(5.6)*.6)*pl*on(4.4)*(.45+.35*key)*out1;
    float hw=smoothstep(0.,.16,h)*.94*fill;
    vec3 hot=ramp(h)*(.34+.62*wrap+.30*rim)*mix(.45,1.,seam)*(1.-.30*fib)+ramp(h)*line*.26; col=mix(col,hot,hw); solid=mix(solid,.82,hw);
    vec3 pk=mix(vec3(1.,.33,.10),vec3(1.,.80,.52),key*.6)*(.62+.55*key+.2*rim)*mix(.5,1.,seam)*(1.-.22*fib)+vec3(1.,.6,.3)*line*(.16+.2*uPulse);
    float sw=smoothstep(.3,.8,sel)*fill; col=mix(col,pk,sw); solid=mix(solid,.86,sw);
    /* tenue sur les muscles, seulement quand la peau est cachée */
    float wn=worn*(1.-uSkin); col=mix(col,col*.58+vec3(.004,.010,.022),wn*(1.-.8*max(sw,hw))); col+=ice*hem*.16*(1.-uSkin)+ice*wn*.05*step(.5,fract((vP.y+vP.x)*.8));
    col+=edgeC*rim*(.62+.13*uTier)*(1.-.5*max(sw,hw))*(1.-.55*uSkin);
    /* cœur du réacteur */
    float bars=step(.80,hash(vec2(floor(vP.y/1.3),tk))); vec3 hc=ice*(.05+.30*key*key+.20*h2*h2+.16*line+.42*bars*(.4+.6*h1)+.5*rim*(.5+h1)); hc=mix(hc,mix(ice,gold(),.5)*(.12+.5*key+.4*bars),on(5.2)*.6);
    col=mix(col,hc,hd); solid=mix(solid,.62,hd);
    float core=length(vP-vec3(0.,131.,9.)); col+=mix(ice,gold(),on(5.6))*exp(-core*core*.030)*on(3.6)*(.75+.25*sin(uT*2.4));
    /* balayage régulier, balayage d'analyse, onde de montée en niveau */
    float rg=vW.y+90.-uRing; col+=ice*(exp(-rg*rg*.9)*.75+exp(-abs(rg)*.13)*.13)*step(0.,uRing);
    float s=abs(vP.y-uScan); col+=ice*exp(-s*s*.35)*.85+ice*smoothstep(26.,0.,uScan-vP.y)*step(vP.y,uScan)*.12;
    float b=length(vP-vec3(0.,131.,0.))-uBurst*150.; col+=mix(vec3(1.,.55,.22),gold(),on(3.))*exp(-b*b*.010)*step(0.,uBurst)*(1.4+uTier*.25)*smoothstep(1.5,.6,uBurst);
    col+=mix(ice,vec3(.85,.95,1.),.4)*melt*.8;
    /* bande d'interférence qui remonte lentement ; l'arrière du corps un peu plus sombre, pour la profondeur */
    float band=exp(-sq((hgt-mod(uT*26.,320.)+40.)/6.))*(1.-uStill); col+=ice*band*.10; col*=.84+.16*smoothstep(-22.,14.,vW.z);
    o=vec4(col,solid); }`;

  /* Os : lumière rouge ajoutée par-dessus le corps, en tranches qui glissent et blocs qui manquent */
  const SVS = COMMON + `
  in vec3 aP; in vec3 aN; in float aB; uniform mat4 uBones[16]; uniform mat4 uVP; uniform mat3 uR; uniform float uGhost; uniform float uStill; out vec3 vN; out vec3 vV; out vec3 vP; out vec3 vW;
  void main(){ mat4 K=uBones[int(aB+.5)]; vec4 p=K*vec4(aP,1.); vP=aP; vN=uR*(mat3(K)*aN); vec3 w=uR*(p.xyz-vec3(0.,90.,0.)); vW=w; vV=normalize(vec3(0.,0.,520.)-w); gl_Position=uVP*p;
    float tk=uStill>.5?3.:mod(floor(uT*6.),89.), row=floor(aP.y/3.4), jolt=uStill>.5?.2:smoothstep(.55,.8,noise(vec2(uT*.7,23.)));
    float slip=(hash(vec2(row,tk))-.5)*step(.86-.45*jolt,hash(vec2(tk*1.7,row)));
    gl_Position.x+=(slip*(2.2+3.*jolt)+uGhost*(.75+1.6*jolt))*length(vec2(uVP[0][0],uVP[2][0])); }`;
  const SFS = COMMON + `
  in vec3 vN; in vec3 vV; in vec3 vP; in vec3 vW; uniform float uGhost; uniform float uForm; uniform float uStill; uniform float uShow; out vec4 o;
  void main(){ vec3 bk=floor(vP*.7); if(uForm<1.&&uForm*1.16-(clamp((vW.y+90.)/190.,0.,1.)*.4+hash(bk.xy+bk.z*5.7)*.6)<0.) discard;
    float e=length(vec3(abs(vP.x)-2.7,(vP.y-168.2)*.95,max(0.,6.-vP.z)))-1.9, ns=length(vec3(vP.x*1.5,vP.y-164.6,max(0.,6.6-vP.z)))-1.1; if(vP.y>157.&&min(e,ns)<0.) discard;
    float f=abs(dot(normalize(vN),normalize(vV))), tk=uStill>.5?3.:mod(floor(uT*6.),89.); vec3 c=floor(vP*.4); float miss=step(.9,hash(c.xy+c.z*3.1+tk));
    float line=.72+.28*step(.5,fract(vP.y*.55-uT*.25*(1.-uStill))); vec3 red=mix(vec3(.86,.02,.05),vec3(.50,.0,.13),abs(uGhost));
    o=vec4(red*(.03+.34*pow(1.-f,1.5)+.05*f)*line*(1.-.75*miss)*uShow*(1.-.5*abs(uGhost)),0.); }`;

  /* Vaisseaux : lumière jaune. uBeat compte les battements ; l'onde part du cœur et s'éloigne, le sang des veines revient */
  const LVS = COMMON + `
  in vec3 aP; in vec3 aN; in float aB; in float aD; uniform mat4 uBones[16]; uniform mat4 uVP; uniform mat3 uR; uniform float uBeat; uniform float uGhost; uniform float uStill; out vec3 vN; out vec3 vV; out vec3 vP; out vec3 vW; out float vA; out float vT;
  float thump(float p){ p=fract(p); return exp(-p*6.)+.5*exp(-sq((p-.24)*11.)); }
  void main(){ float heart=step(aD,-.5), vein=step(499.,aD), d=aD-500.*vein;
    vT=heart>.5?2.:vein; vA=heart>.5?thump(uBeat):vein>.5?.35+.35*sin((uBeat*.5+d/46.)*6.2832):exp(-fract(uBeat-.05-d/170.)*3.4);
    vec3 q=aP+aN*(uGhost*(heart>.5?1.1:.55)+(heart>.5?.75*vA-.25:vein>.5?0.:.16*vA));
    mat4 K=uBones[int(aB+.5)]; vec4 p=K*vec4(q,1.); vP=aP; vN=uR*(mat3(K)*aN); vec3 w=uR*(p.xyz-vec3(0.,90.,0.)); vW=w; vV=normalize(vec3(0.,0.,520.)-w); gl_Position=uVP*p; }`;
  const LFS = COMMON + `
  in vec3 vN; in vec3 vV; in vec3 vP; in vec3 vW; in float vA; in float vT; uniform float uGhost; uniform float uForm; uniform float uStill; uniform float uShow; uniform float uFit; out vec4 o;
  void main(){ vec3 bk=floor(vP*.7); if(uForm<1.&&uForm*1.16-(clamp((vW.y+90.)/190.,0.,1.)*.4+hash(bk.xy+bk.z*5.7)*.6)<0.) discard;
    float f=abs(dot(normalize(vN),normalize(vV))), line=.86+.14*step(.5,fract(vP.y*.55-uT*.25*(1.-uStill)));
    vec3 c=mix(vec3(1.,.74,.03),vec3(1.,.88,.16),clamp(vA,0.,1.)); if(vT>.5&&vT<1.5) c=vec3(1.,.60,.03);
    /* le cœur est fait de plusieurs volumes qui se recouvrent : chacun reste discret, ses bords sont plus vifs */
    float lit=vT>1.5?(.08+.17*vA)*(.5+1.6*sq(1.-f)):(vT>.5?.16+.12*vA:.27+.42*vA)*(.45+.55*f); lit*=(.8+.45*uFit)*(vT>1.5?.3:.4);
    /* discret : on le devine à travers le corps, plus net sur ses bords ; l'opacité, faible, garde le jaune sans le blanchir */
    float k=uGhost>.5?.10:1.; o=vec4(c*lit*line*k*uShow*(.7+.5*sq(1.-f)),uGhost>.5?0.:min(.3,lit*(vT>1.5?1.2:.9))*uShow); }`;

  /* Disques : socle de projection (son arc montre l'XP) et anneaux en orbite */
  const DVS = COMMON + `
  in vec2 aQ; uniform mat4 uVP; uniform mat4 uM; out vec2 q; void main(){ q=aQ; gl_Position=uVP*uM*vec4(aQ.x,0.,aQ.y,1.); }`;
  const DFS = COMMON + `
  in vec2 q; uniform float uKind; uniform float uXp; uniform float uSeed; uniform float uStill; out vec4 o;
  float ring(float r,float at,float w){ float d=abs(r-at)/max(fwidth(r),w); return 1.-clamp(d,0.,1.); }
  void main(){ float r=length(q); if(r>1.) discard; float a=atan(q.x,q.y)/6.2832+.5; vec3 ice=iceOf(), c=vec3(0.); float spin=uT*(1.-uStill);
    if(uKind<.5){
      c+=ice*exp(-r*r*5.)*(.34+.05*uTier);
      /* plancher : quadrillage qui s'efface, puis repères du projecteur */
      vec2 gq=q*9., gd=abs(fract(gq-.5)-.5)/max(fwidth(gq),vec2(.0001)); c+=ice*(1.-clamp(min(gd.x,gd.y),0.,1.))*.16*smoothstep(.66,.15,r);
      c+=ice*ring(r,.60,.008)*.5+ice*ring(r,.645,.016)*step(.5,fract(a*96.))*.22;
      float done=step(a,uXp); vec3 th=mix(vec3(.48,.28,.92),mix(vec3(.88,.20,.54),vec3(1.,.62,.25),smoothstep(.4,1.,a)),smoothstep(0.,.5,a));
      c+=mix(ice*.16,th*1.5,done)*ring(r,.72,.028);
      float tk=step(.5,fract(a*48.+spin*.05)); c+=ice*ring(r,.82,.012)*tk*.45*on(.6);
      c+=ice*ring(r,.92,.010)*step(.62,fract(a*6.-spin*.04))*.8*on(1.6);
      c+=mix(ice,gold(),.5)*ring(r,.97,.010)*step(.8,fract(a*3.+spin*.09))*on(3.6);
      float w=uBurst*1.1; c+=vec3(1.,.62,.28)*exp(-sq((r-w)*14.))*step(0.,uBurst)*smoothstep(1.2,.3,uBurst)*1.6;
      c*=smoothstep(1.,.9,r);
    } else if(uKind>1.5){ /* anneau du scanner */
      c=ice*(ring(r,.93,.010)*.9+exp(-sq((r-.93)*16.))*.22+smoothstep(.2,.93,r)*step(r,.93)*.035)*uXp;
    } else {
      float dash=.35+.65*step(.18,fract(a*(5.+floor(uSeed*7.))+spin*(.05+.03*uSeed))), comet=pow(fract(a-spin*(.11+.05*uSeed)),5.);
      c=mix(ice,gold(),on(5.6)*.7)*(ring(r,.95,.006)*dash*.55+ring(r,.95,.016)*comet*1.5);
    }
    o=vec4(c,0.); }`;
  /* Particules qui montent du socle */
  const PVS = COMMON + `
  in vec4 aS; uniform mat4 uVP; uniform float uPx; uniform float uStill; out float vA;
  void main(){ float life=fract(aS.x+uT*(.05+.07*aS.w)), b=uBurst>=0.?uBurst:0.; float y=life*(150.+uTier*9.)+b*60.*aS.w; float ang=aS.z*6.2832+uT*(.25+.3*aS.w)+life*2.; float rad=(13.+aS.y*26.)*(1.-life*.35)+b*46.*aS.y;
    float shown=step(aS.x*.999,clamp((uTier+.9)/6.6,0.,1.)*.95+(uBurst>=0.?.5:0.));
    vA=shown*sin(life*3.1416)*(.35+.65*aS.w)*(1.-uStill); gl_Position=uVP*vec4(cos(ang)*rad,y,sin(ang)*rad,1.); gl_PointSize=uPx*(1.4+2.6*aS.w*aS.w); }`;
  const PFS = COMMON + `
  in float vA; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*2.; o=vec4(mix(iceOf(),gold(),on(4.6)*.6)*pow(max(0.,1.-d),1.6)*vA*1.3,0.); }`;

  /* Matériel : formes simples, en verre bleuté (supports) ou ambré (charge) */
  const GVS = COMMON + `
  in vec3 aP; in vec3 aN; uniform mat4 uVP; uniform mat4 uM; uniform mat3 uR; out vec3 vN; out vec3 vV; out vec3 vL;
  void main(){ vec4 w=uM*vec4(aP,1.); vL=aP; vN=uR*normalize(transpose(inverse(mat3(uM)))*aN); vV=normalize(vec3(0.,0.,520.)-uR*(w.xyz-vec3(0.,90.,0.))); gl_Position=uVP*w; }`;
  const GFS = COMMON + `
  in vec3 vN; in vec3 vV; in vec3 vL; uniform float uKind; uniform float uShow; out vec4 o;
  void main(){ float f=abs(dot(normalize(vN),normalize(vV))), rim=pow(1.-f,1.6); vec3 c=uKind>.5?vec3(1.,.66,.26):iceOf()*.34; float a=uKind>.5?.62:.22; o=vec4(c*(.16+.34*f+rim*.9)*uShow,a*uShow); }`;
  /* Faisceau du projecteur : un cône de lumière ouvert, plus vif sur les bords */
  const CVS = COMMON + `
  in vec2 aQ; uniform mat4 uVP; uniform mat3 uR; out vec2 q; out float vF;
  void main(){ float a=aQ.x*6.2832; q=aQ; vec3 n=uR*vec3(cos(a),-.12,sin(a)); vF=1.-abs(normalize(n).z); gl_Position=uVP*vec4(vec3(cos(a),0.,sin(a))*mix(30.,48.,aQ.y)+vec3(0.,.5+aQ.y*96.,0.),1.); }`;
  const CFS = COMMON + `
  in vec2 q; in float vF; uniform float uStill; uniform float uShow; out vec4 o;
  void main(){ float s=noise(vec2(q.x*46.,q.y*1.5-uT*.35*(1.-uStill))); o=vec4(iceOf()*sq(1.-q.y)*(.03+.16*vF*vF)*(.35+.9*s)*uShow,0.); }`;
  /* Lueur : l'image est réduite, floutée dans les deux sens, puis ajoutée à l'originale */
  const XVS = `#version 300 es
  in vec2 aQ; out vec2 q; void main(){ q=aQ*.5+.5; gl_Position=vec4(aQ,0.,1.); }`;
  const XFS = `#version 300 es
  precision highp float; in vec2 q; uniform sampler2D uA; uniform sampler2D uB; uniform vec2 uD; uniform float uMode; uniform float uCA; uniform float uFlick; out vec4 o;
  void main(){
    if(uMode<.5){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(float(i%2)-.5,float(i/2)-.5)*2.; c+=texture(uA,q+d*uD).rgb; } c*=.25; o=vec4(c*smoothstep(.12,.75,max(c.r,max(c.g,c.b))),1.); }
    else if(uMode<1.5){ vec3 c=texture(uA,q).rgb*.227; c+=(texture(uA,q+uD*1.385).rgb+texture(uA,q-uD*1.385).rgb)*.316; c+=(texture(uA,q+uD*3.231).rgb+texture(uA,q-uD*3.231).rgb)*.0703; o=vec4(c,1.); }
    else { /* franges de couleur vers les bords, comme une optique de projecteur ; un grain d'un niveau de gris : pas de paliers dans les dégradés */
      vec2 d=(q-.5)*uCA; vec4 c=texture(uA,q); c.r=texture(uA,q+d).r; c.b=texture(uA,q-d).b; float dz=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
      o=vec4((c.rgb+texture(uB,q).rgb*.75)*uFlick+dz/255.*c.a,c.a); } }`;
  /* cylindre (rayon 1, hauteur 1), boîte (côté 1) et boule (rayon 1) dans un seul tampon */
  function gearMesh() {
    const P = [], N = [], part = [], tri = (...v) => v.forEach(([p, n]) => { P.push(...p); N.push(...n); }), S = 18, c = k => Math.cos(k / S * 2 * Math.PI), s = k => Math.sin(k / S * 2 * Math.PI), cut = () => { const a = part.length ? part[part.length - 1][0] + part[part.length - 1][1] : 0; part.push([a, P.length / 3 - a]); };
    for (let k = 0; k < S; k++) { const a = [c(k), 0, s(k)], b = [c(k + 1), 0, s(k + 1)], A = [a[0], 1, a[2]], B = [b[0], 1, b[2]]; tri([a, a], [A, a], [B, b]); tri([a, a], [B, b], [b, b]); tri([[0, 1, 0], [0, 1, 0]], [B, [0, 1, 0]], [A, [0, 1, 0]]); tri([[0, 0, 0], [0, -1, 0]], [a, [0, -1, 0]], [b, [0, -1, 0]]); } cut();
    [0, 1, 2].forEach(ax => [-1, 1].forEach(sg => { const n = [0, 0, 0]; n[ax] = sg; const q = (u, v) => { const p = [0, 0, 0]; p[ax] = sg / 2; p[(ax + 1) % 3] = u / 2; p[(ax + 2) % 3] = v / 2; return [p, n]; }; tri(q(-1, -1), q(1, -1), q(1, 1)); tri(q(-1, -1), q(1, 1), q(-1, 1)); })); cut();
    const U = (i, j) => { const a = i / 10 * Math.PI, p = [Math.sin(a) * c(j), Math.cos(a), Math.sin(a) * s(j)]; return [p, p]; }; for (let i = 0; i < 10; i++) for (let j = 0; j < S; j++) { tri(U(i, j), U(i + 1, j), U(i + 1, j + 1)); tri(U(i, j), U(i + 1, j + 1), U(i, j + 1)); } cut();
    return { P: new Float32Array(P), N: new Float32Array(N), part };
  }
  function gearMat(g) {
    const M = new Float32Array(16); M[15] = 1;
    if (g.t === 0) { const d = [g.b[0] - g.a[0], g.b[1] - g.a[1], g.b[2] - g.a[2]], y = norm(d), x = norm(Math.abs(y[0]) < 0.9 ? cross(y, [1, 0, 0]) : cross(y, [0, 0, 1])), z = cross(x, y); x.forEach((v, i) => { M[i] = v * g.r; M[4 + i] = d[i]; M[8 + i] = z[i] * g.r; M[12 + i] = g.a[i]; }); }
    else if (g.t === 1) { const a = g.pitch * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [w, h, d] = g.size; M[0] = w; M[5] = c * h; M[6] = s * h; M[9] = -s * d; M[10] = c * d; M[12] = g.c[0]; M[13] = g.c[1]; M[14] = g.c[2]; }
    else { M[0] = M[5] = M[10] = g.r; M[12] = g.c[0]; M[13] = g.c[1]; M[14] = g.c[2]; }
    return M;
  }

  function create(canvas, { onPick, still, onFrame, sex, fat } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    /* point de chaque muscle à désigner, et son symétrique */
    function marks({ P, N, own: M }) {
    const spots = {}, twin = {};
    MUSCLES.forEach((m, id) => {
      if (!id) return; const v = VIEW[m], dx = Math.sin(v[0]), dz = Math.cos(v[0]); let n = 0, cx = 0, cy = 0, cz = 0;
      const ok = i => M[i] === id && P[i * 3] > 0.5 && N[i * 3] * 0.2 + N[i * 3 + 2] * Math.sign(dz) > 0.3;
      for (let i = 0; i < M.length / 2; i++) if (ok(i)) { n++; cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2]; }
      cx /= n; cy /= n; cz /= n; let best = 1e9; for (let i = 0; i < M.length / 2; i++) if (ok(i)) { const d = Math.hypot(P[i * 3] - cx, P[i * 3 + 1] - cy, P[i * 3 + 2] - cz); if (d < best) { best = d; spots[m] = { i, p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]] }; } }
    });
    Object.entries(spots).forEach(([m, s]) => { let best = 1e9; for (let i = 0; i < P.length / 3; i++) { const d = Math.hypot(P[i * 3] + s.p[0], P[i * 3 + 1] - s.p[1], P[i * 3 + 2] - s.p[2]); if (d < best) { best = d; twin[m] = i; } } });
    return { spots, twin };
    }
    const gear = gearMesh(), made = {}; let mesh = null, skin, bones, veins, headAt, headN, REST = Moves.rest(), spots = {}, twin = {}, kind = '', fatAt = -1;
    /* silhouette m, f ou n : null tant que son calcul n'est pas arrivé (la première fois après une mise à jour) */
    function prepare(k) {
      if (k in made) return made[k];
      made[k] = null;
      geometryOf(k).then(g => {
        /* articulations des doigts au repos (côté x > 0) et axe de flexion de chaque doigt, pour le shader */
        const s = figure(k + '0'), H = handOf(s), fj = new Float32Array(60); [...H.fingers, H.thumb].forEach((F, i) => { [F.J[0], F.J[1], F.J[2], F.axis].forEach((v, j) => fj.set(v, (i * 4 + j) * 3)); });
        made[k] = { g, fj, rig: Rig({ dx: s.dx, kx: s.kx, hand: s.hand }), bones: skeleton(s), veins: vessels(s), E: new Float32Array(g.P.length / 3 * 4), ...marks(g) };
      }, () => { delete made[k]; });
      return null;
    }
    function model(k) {
      kind = k; const m = made[k]; mesh = m.g; ({ bones, veins, spots, twin } = m); skin = { B: mesh.B, K: mesh.K }; headAt = mesh.headAt; headN = mesh.headN; Moves = m.rig; REST = Moves.rest(); fatAt = -1;
    }
    /* peau posée à la corpulence f (0 à 4, sans palier) : épaisseur et normale mêlées entre les deux corpulences calculées les plus proches */
    function dress(f) {
      const { H, E: EN, N } = mesh, E = made[kind].E, n = E.length / 4, l = Math.max(0, Math.min(3.999, f)), i = Math.floor(l), t = l - i;
      for (let v = 0; v < n; v++) {
        let x, y, z, w0, w1, x1, y1, z1;
        if (i) { const o = v * 12 + (i - 1) * 3; x = EN[o] / 127; y = EN[o + 1] / 127; z = EN[o + 2] / 127; w0 = H[v * 4 + i - 1]; } else { x = N[v * 3]; y = N[v * 3 + 1]; z = N[v * 3 + 2]; w0 = 0; }
        const o1 = v * 12 + i * 3; x1 = EN[o1] / 127; y1 = EN[o1 + 1] / 127; z1 = EN[o1 + 2] / 127; w1 = H[v * 4 + i];
        x += (x1 - x) * t; y += (y1 - y) * t; z += (z1 - z) * t; const L = Math.hypot(x, y, z) || 1;
        E[v * 4] = x / L; E[v * 4 + 1] = y / L; E[v * 4 + 2] = z / L; E[v * 4 + 3] = w0 + (w1 - w0) * t;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, B.fat); gl.bufferSubData(gl.ARRAY_BUFFER, 0, E); fatAt = f;
    }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const program = (vs, fs, attrs, unis) => {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return { p, u: Object.fromEntries(['uT', 'uTier', 'uBurst', 'uVP', 'uStill', ...unis].map(n => [n, gl.getUniformLocation(p, n)])) };
    };
    const vao = (parts, index, bufs = []) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      parts.forEach(([d, n], i) => { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
      if (index) { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
      gl.bindVertexArray(null); return v;
    };
    const DOTS = 320, SEG = 64; let B, K, L, D, Q, E, C, X, post = null, ready = false;
    /* image intermédiaire lissée (msaa), puis deux petites images pour la lueur ; null si l'appareil refuse */
    function makePost(w, h) {
      if (post) { post.tex.forEach(x => gl.deleteTexture(x)); post.fb.forEach(x => gl.deleteFramebuffer(x)); post.rb.forEach(x => gl.deleteRenderbuffer(x)); }
      const tex = [], fb = [], rb = [], bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
      const target = (W, H) => { const x = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); tex.push(x); fb.push(f); };
      target(w, h); target(bw, bh); target(bw, bh);
      const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); fb.push(f);
      [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([k, at]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); rb.push(r); });
      const ok = fb.every(x => { gl.bindFramebuffer(gl.FRAMEBUFFER, x); return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      post = { tex, fb, rb, w, h, bw, bh, ok };
    }
    function glow() {
      const { w, h, bw, bh, fb, tex } = post; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb[3]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb[0]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(X.p); gl.bindVertexArray(X.v); gl.uniform1i(X.u.uA, 0); gl.uniform1i(X.u.uB, 1);
      const step = (to, W, H, src, mode, dx, dy) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1f(X.u.uMode, mode); gl.uniform2f(X.u.uD, dx, dy); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      step(fb[1], bw, bh, tex[0], 0, 1 / w, 1 / h);
      for (let k = 1; k < 3; k++) { step(fb[2], bw, bh, tex[1], 1, k / bw, 0); step(fb[1], bw, bh, tex[2], 1, 0, k / bh); }
      gl.uniform1f(X.u.uCA, still ? 0 : 0.0045 + 0.012 * st.dip); gl.uniform1f(X.u.uFlick, 1 - 0.22 * st.dip);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]); step(null, w, h, tex[0], 2, 0, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    }
    /* corps : positions, normales, sens des fibres, appartenance aux 16 muscles (octets), os, et peau (mise à jour quand la corpulence change) */
    function bodyVao() {
      const v = gl.createVertexArray(), bufs = []; gl.bindVertexArray(v);
      const put = (d, use) => { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, use || gl.STATIC_DRAW); return b; };
      const at = (i, n, type, nm, stride, off) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, nm, stride, off); };
      put(mesh.P); at(0, 3, gl.FLOAT, false, 0, 0); put(mesh.N); at(1, 3, gl.FLOAT, false, 0, 0); put(mesh.T); at(2, 3, gl.FLOAT, false, 0, 0);
      put(mesh.MB); for (let q = 0; q < 4; q++) at(3 + q, 4, gl.BYTE, true, 16, q * 4);
      put(mesh.B); at(7, 4, gl.FLOAT, false, 0, 0); put(mesh.K); at(8, 4, gl.FLOAT, false, 0, 0);
      B.fat = put(made[kind].E, gl.DYNAMIC_DRAW); at(9, 4, gl.FLOAT, false, 0, 0); put(mesh.X); at(10, 4, gl.UNSIGNED_BYTE, false, 0, 0);
      const ib = gl.createBuffer(); bufs.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.I, gl.STATIC_DRAW);
      gl.bindVertexArray(null); B.bufs = bufs; return v;
    }
    const surface = () => { [B, K, L].forEach(x => { if (x.v && !gl.isContextLost()) { x.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(x.v); } x.v = null; }); if (!mesh) return; K.v = vao([[bones.P, 3], [bones.N, 3], [bones.B, 1]], null, K.bufs = []); L.v = vao([[veins.P, 3], [veins.N, 3], [veins.B, 1], [veins.D, 1]], null, L.bufs = []); B.v = bodyVao(); fatAt = -1; };
    function setup() {
      B = program(VS, FS, ['aP', 'aN', 'aT', 'aM0', 'aM1', 'aM2', 'aM3', 'aB', 'aW', 'aE', 'aX'], ['uR', 'uHeat', 'uSel', 'uGrow', 'uShell', 'uScan', 'uPulse', 'uPass', 'uBones', 'uBreath', 'uGhost', 'uCalm', 'uRing', 'uForm', 'uDef', 'uWear', 'uLayer', 'uSkin', 'uFJ', 'uGrip']);
      K = program(SVS, SFS, ['aP', 'aN', 'aB'], ['uR', 'uBones', 'uGhost', 'uForm', 'uShow']);
      L = program(LVS, LFS, ['aP', 'aN', 'aB', 'aD'], ['uR', 'uBones', 'uGhost', 'uForm', 'uShow', 'uBeat', 'uFit']); surface();
      E = program(GVS, GFS, ['aP', 'aN'], ['uR', 'uM', 'uKind', 'uShow']); E.v = vao([[gear.P, 3], [gear.N, 3]]);
      D = program(DVS, DFS, ['aQ'], ['uM', 'uKind', 'uXp', 'uSeed']); D.v = vao([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]]);
      Q = program(PVS, PFS, ['aS'], ['uPx']); Q.v = vao([[Float32Array.from({ length: DOTS * 4 }, () => Math.random()), 4]]);
      const cone = []; for (let i = 0; i <= SEG; i++) cone.push(i / SEG, 0, i / SEG, 1); C = program(CVS, CFS, ['aQ'], ['uR', 'uShow']); C.v = vao([[new Float32Array(cone), 2]]);
      X = program(XVS, XFS, ['aQ'], ['uA', 'uB', 'uD', 'uMode', 'uCA', 'uFlick']); X.v = vao([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]]); post = null;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); ready = true;
    }
    setup();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
    canvas.addEventListener('webglcontextrestored', setup);

    const arr = () => new Float32Array(16);
    const st = { grip: [0.12, 0.12], pt: 0, dip: 0, dipAt: 9, dipT: -9, fat: Math.max(0, Math.min(4, fat ?? 1)), fatT: Math.max(0, Math.min(4, fat ?? 1)), skin: 1, skinT: 1, rot: 0.35, rotT: 0.35, vel: 0, y: 90, yT: 90, zoom: 1, zoomT: 1, heat: arr(), heatT: arr(), sel: arr(), selT: arr(), grow: arr(), growT: arr(), tier: 0, tierT: 0, xp: 0, xpT: 0, burst: -1, scan: 400, on: true, t0: performance.now(), move: null, since: 0, hold: null, bones: new Float32Array(REST), id: null, cue: null, form: 0, bony: 1, bonyT: 1, vein: 1, veinT: 1, fit: 0.3, fitT: 0.3, bpm: 64, bpmT: 64, beat: 0, box: null, calm: 0, phase: 0, gear: [], px: 0, b: 0, spin: 0, seen: 0.35, tired: 0, hips: 0, mood: { tired: 0, hips: 0, pant: 0 }, look: [0, 0], lookT: [0, 0], g: null, next: 5, last: '' };
    let R = new Float32Array(9), dist = 560, half = 0.18, aspect = 1, VPm = null;
    const cam = () => { const c = Math.cos(st.rot), s = Math.sin(st.rot); return [c, s]; };
    /* rotation autour de y ; caméra en face, à dist cm */
    function matrices() {
      const [c, s] = cam(), w = Math.max(half * aspect, 0.083) / aspect, hf = Math.max(half, w) / st.zoom;
      const f = 1 / hf, n = 60, r = 1200, A = -(r + n) / (r - n), B = -2 * r * n / (r - n);
      R = new Float32Array([c, 0, -s, 0, 1, 0, s, 0, c]);
      return [f, VPm = new Float32Array([
        f / aspect * c, 0, A * -s, s,
        0, f, 0, 0,
        f / aspect * s, 0, A * c, -c,
        -st.px * f / aspect, -st.y * f, -dist * A + B, dist])];
    }
    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      const top = canvas.getBoundingClientRect().top * dpr, b = st.box, perCm = (W, H) => H / (2 * Math.max(half, Math.max(half * W / H, 0.083) / (W / H)) * dist);
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        /* la zone change de taille (autre page, texte plus long) : le personnage reste où il est, puis glisse vers son nouveau cadrage */
        if (b && b.in === canvas.parentElement && b.w === w && !still) { const s = perCm(w, b.h) * st.zoom; st.zoom = s / perCm(w, h); st.y += (b.top - top + (b.h - h) / 2) / s; }
        canvas.width = w; canvas.height = h;
      }
      if (w && h) st.box = { top, w, h, in: canvas.parentElement };
      aspect = (canvas.width || 1) / (canvas.height || 1);
    }
    const ease = (a, b, k) => a + (b - a) * k;
    /* disque de rayon r, à la hauteur y, incliné de tx et tz radians */
    const disc = (r, y, tx, tz) => { const a = Math.cos(tx), b = Math.sin(tx), c = Math.cos(tz), d = Math.sin(tz); return new Float32Array([r * c, r * d, 0, 0, -d, c * a, b, 0, r * d * b, -r * c * b, r * a, 0, 0, y, 0, 1]); };
    /* posture au repos : humeur, élan de rotation et gestes tranquilles, tirés au hasard toutes les 10 à 18 secondes */
    const IDLE = ['roll', 'hand', 'neck', 'stretch', 'look', 'nape', 'cross', 'flex'];
    function alive(dt, k) {
      const M = st.mood; st.b += dt * (1.1 + 2.4 * M.pant); st.tired = ease(st.tired, M.tired, k * 0.4); st.hips = ease(st.hips, M.hips, k * 0.4); st.look = st.look.map((v, i) => ease(v, st.lookT[i], k * 0.6));
      const turn = dt ? (st.rot - st.seen) / dt : 0; st.seen = st.rot; st.spin = ease(st.spin, Math.max(-1.6, Math.min(1.6, turn * 0.35)), 1 - Math.exp(-4 * dt));
      if (still) return Moves.idle({ s: 1.2, b: 0, tired: st.tired, hips: st.hips });
      const s = (last - st.t0) / 1000;
      if (st.g && (st.g.q += dt / Moves.GESTURES[st.g.k].d) >= 1) { st.g = null; st.next = s + 10 + Math.random() * 8; }
      if (!st.g && !st.move && s > st.next) { const l = IDLE.filter(x => x !== st.last && !(M.hips && x !== 'neck') && !(M.tired > 0.5 && ['stretch', 'flex', 'cross'].includes(x)) && !(st.lookT[1] && ['hand', 'flex', 'look', 'nape'].includes(x))); st.last = l[Math.floor(Math.random() * l.length)]; st.g = { k: st.last, q: 0 }; }
      return Moves.idle({ s, b: st.b, tired: st.tired, hips: st.hips, spin: st.spin, look: st.look, g: st.g });
    }
    let last = performance.now(), raf = 0;
    /* une poignée (barre, haltère, câble, boule) est-elle dans la main ? */
    const held = (g, h) => {
      if (g.t === 2) return Math.hypot(h[0] - g.c[0], h[1] - g.c[1], h[2] - g.c[2]) < g.r + 3;
      if (g.t) return false; const d = [g.b[0] - g.a[0], g.b[1] - g.a[1], g.b[2] - g.a[2]], w = [h[0] - g.a[0], h[1] - g.a[1], h[2] - g.a[2]], t = Math.max(0, Math.min(1, (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1)));
      return Math.hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t) < g.r + 2.5;
    };
    /* cadrage : sur le mouvement montré, sinon sur le point choisi */
    function frameOn(k) {
      const box = st.move && Moves.extent(st.move), base = Math.max(half, Math.max(half * aspect, 0.083) / aspect);
      st.px = ease(st.px, box ? box.x : 0, k); st.y = ease(st.y, box ? box.y : st.yT, k); st.zoom = ease(st.zoom, box ? Math.min(1.7, base * 560 * 0.95 / Math.max(box.h, box.w / aspect)) : st.zoomT, k);
    }
    /* image invisible : on passe d'un coup à la nouvelle scène */
    function cut(now) {
      const c = st.cue; st.cue = null; if (c.kind !== kind) { model(c.kind); if (ready) surface(); }
      st.fat = st.fatT;
      st.id = c.id; st.move = c.id ? Moves.MOVES[c.id] : null; st.since = now + 350; st.hold = null; st.phase = 0; if (!dragging) st.rot = st.rotT; st.seen = st.rot; st.spin = 0; st.calm = st.move ? 1 : 0; st.heat.set(st.heatT); frameOn(1);
    }
    function draw(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; size();
      /* changement d'exercice : l'image se dissout, la pose, le matériel et la caméra changent pendant qu'elle est invisible, puis elle se reforme */
      if (st.cue) { st.form = Math.max(0, st.form - dt / 0.2); if (!st.form && prepare(st.cue.kind)) cut(now); } else st.form = Math.min(1, st.form + dt / 0.45);
      if (!dragging && !st.cue) {
        if (Math.abs(st.vel) > 0.02) { st.rotT += st.vel * dt; st.vel *= Math.exp(-3.2 * dt); }
        st.rot = ease(st.rot, st.rotT + (still ? 0 : Math.sin((now - st.t0) / 2600) * 0.09), 1 - Math.exp(-7 * dt));
      }
      const k = 1 - Math.exp(-6 * dt), slow = 1 - Math.exp(-2.2 * dt); if (!st.cue) frameOn(k); st.tier = ease(st.tier, st.tierT, slow); st.xp = ease(st.xp, st.xpT, slow);
      for (let i = 0; i < 16; i++) { st.heat[i] = ease(st.heat[i], st.heatT[i], 1 - Math.exp(-3 * dt)); st.sel[i] = ease(st.sel[i], st.selT[i], 1 - Math.exp(-11 * dt)); st.grow[i] = ease(st.grow[i], st.growT[i], slow); }
      if (st.scan > -30) st.scan -= dt * 150;
      if (st.burst >= 0) { st.burst += dt; if (st.burst > 1.6) st.burst = -1; }
      /* mouvement montré : le corps passe d'une pose à l'autre, l'ancien matériel s'efface, le nouveau apparaît une fois en place */
      st.calm = ease(st.calm, st.move ? 1 : 0, k); st.bony = ease(st.bony, st.bonyT, k); st.vein = ease(st.vein, st.veinT, k); st.fit = ease(st.fit, st.fitT, slow); st.bpm = ease(st.bpm, st.bpmT, 1 - Math.exp(-0.9 * dt)); st.fat = ease(st.fat, st.fatT, 1 - Math.exp(-1.4 * dt)); st.skin = ease(st.skin, st.skinT, k); st.beat = still ? 0.04 : (st.beat + dt * st.bpm / 60) % 64;
      let want = REST, grip = [0, 0]; st.gear = [];
      if (!st.move) { const o = alive(dt, k); want = Moves.solve(o).M; grip = o.grip || grip; } else st.seen = st.rot;
      if (st.move) {
        /* la pose de l'exercice, assouplie (souffle, tête qui suit) ; les mains se ferment sur une poignée proche */
        const c = st.hold === null ? Moves.clockOf(st.move, Math.max(0, now - st.since) / 1000, false) : { t: st.hold, k: 0, e: 1 }, v = dt ? Math.max(-3, Math.min(3, (c.t - st.pt) / dt)) : 0, r = Moves.solve(Moves.soften(st.move.f(c.t), still ? 0 : (now - st.t0) / 1000, v));
        st.pt = c.t; want = r.M; st.phase = c.k; st.gear = st.move.g(r.J, c.t); grip = r.J.hand.map(h => st.gear.some(g => held(g, h)) ? 1 : 0); st.heat.forEach((v, i) => { st.heat[i] = ease(v, st.heatT[i] * c.e, 1 - Math.exp(-5 * dt)); }); }
      st.bones.set(want); st.grip = st.grip.map((v, i) => ease(v, grip[i], 1 - Math.exp(-7 * dt)));
      /* le signal décroche de loin en loin : l'image vacille un instant, moins pendant un exercice */
      if (!still) { const s = (now - st.t0) / 1000; if (s > st.dipAt) { st.dipAt = s + 8 + Math.random() * 14; st.dipT = s; } const x = s - st.dipT; st.dip = x >= 0 && x < 0.5 ? (Math.sin(x * 55) > 0 ? 1 : 0.3) * (1 - x / 0.5) * (1 - 0.7 * st.calm) : 0; }
      if (!ready) return;
      if (!post || post.w !== canvas.width || post.h !== canvas.height) makePost(canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, post.ok ? post.fb[3] : null); gl.depthMask(true); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const [, VP] = matrices(), T = ((now - st.t0) / 1000) % 3600;
      const use = P => { gl.useProgram(P.p); gl.bindVertexArray(P.v); gl.uniform1f(P.u.uT, still ? 4 : T); gl.uniform1f(P.u.uTier, st.tier); gl.uniform1f(P.u.uBurst, st.burst); gl.uniform1f(P.u.uStill, still ? 1 : 0); gl.uniformMatrix4fv(P.u.uVP, false, VP); };
      /* anneau du scanner : il monte et descend le long du corps, sauf pendant un exercice */
      const ringY = still || st.calm > 0.6 ? -1 : 93 - 88 * Math.cos(T * 0.55);
      if (mesh) {
      if (Math.abs(st.fat - fatAt) > 0.004) dress(st.fat);
      const sk = SHAPES[kind], layer = x => gl.uniform1f(u.uLayer, x);
      use(B); const u = B.u; gl.uniformMatrix4fv(u.uBones, false, st.bones); gl.uniform3fv(u.uFJ, made[kind].fj); gl.uniform2f(u.uGrip, st.grip[0], st.grip[1]); gl.uniform1f(u.uSkin, st.skin); layer(st.skin);
      gl.uniformMatrix3fv(u.uR, false, R); gl.uniform1fv(u.uHeat, st.heat); gl.uniform1fv(u.uSel, st.sel); gl.uniform1fv(u.uGrow, st.grow); gl.uniform1f(u.uBreath, still || st.move ? 0 : 0.45 + 0.45 * Math.sin(st.b)); gl.uniform1f(u.uGhost, 0); gl.uniform1f(u.uCalm, st.calm); gl.uniform1f(u.uForm, st.form); gl.uniform1f(u.uDef, sk.def); gl.uniform1f(u.uWear, sk.wear); gl.uniform1f(u.uRing, ringY); gl.uniform1f(u.uScan, st.scan); gl.uniform1f(u.uPulse, still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420));
      const body = (pass, shell, face, n = mesh.I.length) => { gl.cullFace(face); gl.uniform1f(u.uPass, pass); gl.uniform1f(u.uShell, shell); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); };
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthMask(true); body(0, 0, gl.FRONT);
      if (st.tier > 2.5) body(2, 1.6 + st.tier * 0.45 + (still ? 0 : Math.sin(T * 1.7) * 0.4), gl.FRONT);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(false); gl.uniform1f(u.uPass, 3); gl.uniform1f(u.uShell, 0); gl.cullFace(gl.BACK);
      layer(0); [-1, 1].forEach(g => { gl.uniform1f(u.uGhost, g); gl.drawElements(gl.TRIANGLES, headN, gl.UNSIGNED_INT, headAt * 4); }); gl.uniform1f(u.uGhost, 0); gl.depthMask(true);
      /* profondeur d'abord, couleur ensuite : sinon les triangles d'un bras et du buste se mélangent au hasard de l'ordre de dessin */
      const solid = f => { gl.colorMask(false, false, false, false); f(); gl.colorMask(true, true, true, true); f(); };
      solid(() => body(1, 0, gl.BACK));
      /* peau et graisse par-dessus les muscles, sans la tête : elle laisse voir dessous, plus laiteuse là où elle est épaisse */
      if (st.skin > 0.01) { gl.depthMask(false); layer(1); body(4, 0, gl.BACK, headAt); gl.depthMask(true); }
      gl.disable(gl.CULL_FACE);
      if (st.gear.length) { use(E); gl.uniformMatrix3fv(E.u.uR, false, R); gl.uniform1f(E.u.uShow, st.form); solid(() => st.gear.forEach(g => { gl.uniform1f(E.u.uKind, g.k); gl.uniformMatrix4fv(E.u.uM, false, gearMat(g)); gl.drawArrays(gl.TRIANGLES, ...gear.part[g.t]); })); }
      gl.depthMask(false);
      /* squelette : trois passages décalés donnent le flou ; il s'efface un peu quand des muscles chauffent ou sont choisis */
      if (st.bony > 0.01) { let hot = 0; for (let i = 1; i < 16; i++) hot = Math.max(hot, st.sel[i], st.heat[i] * st.calm); use(K); gl.uniformMatrix4fv(K.u.uBones, false, st.bones); gl.uniformMatrix3fv(K.u.uR, false, R); gl.uniform1f(K.u.uForm, st.form); gl.uniform1f(K.u.uShow, st.bony * (1 - 0.45 * Math.min(1, hot))); gl.disable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); [-1, 1, 0].forEach(g => { gl.uniform1f(K.u.uGhost, g); gl.drawArrays(gl.TRIANGLES, 0, bones.n); }); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); }
      /* vaisseaux : un halo, puis le trait net */
      if (st.vein > 0.01) { let hot = 0; for (let i = 1; i < 16; i++) hot = Math.max(hot, st.sel[i], st.heat[i] * st.calm); use(L); gl.uniformMatrix4fv(L.u.uBones, false, st.bones); gl.uniformMatrix3fv(L.u.uR, false, R); gl.uniform1f(L.u.uForm, st.form); gl.uniform1f(L.u.uBeat, st.beat); gl.uniform1f(L.u.uFit, st.fit); gl.uniform1f(L.u.uShow, st.vein * (1 - 0.35 * Math.min(1, hot))); gl.disable(gl.DEPTH_TEST); [1, 0].forEach(g => { gl.uniform1f(L.u.uGhost, g); gl.drawArrays(gl.TRIANGLES, 0, veins.n); }); gl.enable(gl.DEPTH_TEST); }
      } else gl.depthMask(false);
      use(D); const ring = (kind, seed, m) => { gl.uniform1f(D.u.uKind, kind); gl.uniform1f(D.u.uSeed, seed); gl.uniformMatrix4fv(D.u.uM, false, m); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      if (ringY >= 0) { gl.uniform1f(D.u.uXp, (1 - st.calm) * st.form * Math.max(0, Math.min(1, 2.4 - st.zoom * 1.4))); ring(2, 0, disc(43, ringY, 0, 0)); }
      gl.uniform1f(D.u.uXp, st.xp); ring(0, 0, disc(52 + 34 * st.calm, 0.4, 0, 0));
      /* les anneaux s'effacent pendant une démonstration */
      const w = still ? 0 : T, up = x => Math.max(0, Math.min(1, st.tier - x)) * (1 - st.calm);
      if (st.tier > 2.6) ring(1, 0.2, disc(47 * up(2.6) + 0.1, 112, 0.20 + Math.sin(w * 0.5) * 0.05, 0.12));
      if (st.tier > 3.6) ring(1, 0.6, disc(43 * up(3.6) + 0.1, 128, -0.24, 0.30 + Math.sin(w * 0.4) * 0.06));
      if (st.tier > 4.6) ring(1, 0.9, disc(52 * up(4.6) + 0.1, 96, 0.30, -0.22));
      if (st.tier > 5.6) ring(1, 0.4, disc(30 * up(5.6) + 0.1, 186, 0.10, Math.sin(w * 0.6) * 0.08));
      use(C); gl.uniformMatrix3fv(C.u.uR, false, R); gl.uniform1f(C.u.uShow, 1 - st.calm); gl.drawArrays(gl.TRIANGLE_STRIP, 0, SEG * 2 + 2);
      { use(Q); gl.uniform1f(Q.u.uPx, canvas.height / 420 * Math.sqrt(st.zoom)); gl.drawArrays(gl.POINTS, 0, DOTS); }
      gl.depthMask(true); if (post.ok) glow(); gl.bindVertexArray(null);
      if (onFrame) onFrame();
    }
    /* position d'un point de la surface dans la posture affichée */
    function posed(i, out, o = 0) {
      const { P, N } = mesh, th = made[kind].E[i * 4 + 3] * st.skin, x = P[i * 3] + N[i * 3] * th, y = P[i * 3 + 1] + N[i * 3 + 1] * th, z = P[i * 3 + 2] + N[i * 3 + 2] * th, b = st.bones; let X = 0, Y = 0, Z = 0;
      for (let q = 0; q < 4; q++) { const w = skin.K[i * 4 + q], j = skin.B[i * 4 + q] * 16; if (!w) continue; X += w * (b[j] * x + b[j + 4] * y + b[j + 8] * z + b[j + 12]); Y += w * (b[j + 1] * x + b[j + 5] * y + b[j + 9] * z + b[j + 13]); Z += w * (b[j + 2] * x + b[j + 6] * y + b[j + 10] * z + b[j + 14]); }
      out[o] = X; out[o + 1] = Y; out[o + 2] = Z; return out;
    }
    function locate(m, side) {
      const s = spots[m]; if (!s || !VPm) return null; const [c, sn] = cam(); let bestS = null;
      [1, -1].forEach(k => { const [x, y, z] = posed(k > 0 ? s.i : twin[m], []), w = x * VPm[3] + z * VPm[11] + VPm[15], nz = -sn * s.n[0] * k + c * s.n[2], px = ((x * VPm[0] + z * VPm[8]) / w * 0.5 + 0.5) * canvas.clientWidth, q = { x: px, y: (0.5 - (y * VPm[5] + VPm[13]) / w * 0.5) * canvas.clientHeight, seen: nz > 0.05 }; if (!bestS || (side > 0 ? q.x > bestS.x : q.x < bestS.x)) bestS = q; });
      return bestS;
    }
    const loop = now => { if (st.on && !document.hidden) draw(now); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    /* Muscle sous le doigt : lancer de rayon sur les triangles, dans le repère du corps */
    function pick(cx, cy) {
      if (!mesh) return null; const r = canvas.getBoundingClientRect(), [f] = matrices(), nx = ((cx - r.left) / r.width * 2 - 1) * aspect / f, ny = (1 - (cy - r.top) / r.height * 2) / f, [c, s] = cam();
      const inv = (x, z) => [c * x - s * z, s * x + c * z];
      const [ex, ez] = inv(0, dist), [dx, dz] = inv(nx, -1), E = [ex, st.y, ez], D = [dx, ny, dz], { I, own: M } = mesh, P = new Float32Array(mesh.P.length); for (let i = 0; i < P.length / 3; i++) posed(i, P, i * 3); let best = 1e9, hit = 0;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, g = I[t + 2] * 3;
        const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[g] - P[a], P[g + 1] - P[a + 1], P[g + 2] - P[a + 2]];
        const px = D[1] * e2[2] - D[2] * e2[1], py = D[2] * e2[0] - D[0] * e2[2], pz = D[0] * e2[1] - D[1] * e2[0], det = e1[0] * px + e1[1] * py + e1[2] * pz;
        if (det < 1e-9) continue;
        const tx = E[0] - P[a], ty = E[1] - P[a + 1], tz = E[2] - P[a + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = ty * e1[2] - tz * e1[1], qy = tz * e1[0] - tx * e1[2], qz = tx * e1[1] - ty * e1[0], v = (D[0] * qx + D[1] * qy + D[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const w = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det; if (w > 0 && w < best) { best = w; hit = M[I[t]]; }
      }
      return best < 1e9 ? MUSCLES[hit] : null;
    }
    let dragging = false, down = null;
    canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, rot: st.rot, t: performance.now(), lx: e.clientX, lt: performance.now() }; dragging = false; st.vel = 0; });
    canvas.addEventListener('pointermove', e => {
      if (!down) return; const dx = e.clientX - down.x;
      if (!dragging && Math.abs(dx) > 7) { dragging = true; down.x = e.clientX; down.rot = st.rot; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* pointeur relâché */ } return; }
      if (dragging) { st.rot = st.rotT = down.rot + (e.clientX - down.x) * 0.011; const n = performance.now(); if (n > down.lt) st.vel = (e.clientX - down.lx) * 0.011 / ((n - down.lt) / 1000) * 0.6; down.lx = e.clientX; down.lt = n; }
    });
    const up = e => {
      if (!down) return;
      if (!dragging && e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && onPick) { const m = pick(e.clientX, e.clientY); if (m && m !== 'neutral') onPick(m); }
      if (performance.now() - down.lt > 90) st.vel = 0; st.vel = Math.max(-9, Math.min(9, st.vel)); st.rotT = st.rot; down = null; dragging = false;
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

    /* tourne par le chemin le plus court */
    const turn = a => { const T = Math.PI * 2; let d = (a - st.rot) % T; if (d > Math.PI) d -= T; if (d < -Math.PI) d += T; st.vel = 0; st.rotT = st.rot + d; };
    /* ce vers quoi on va ; revenir à la scène encore affichée annule le changement */
    const want = () => st.cue || { id: st.id, kind }, cue = (id, k) => { st.cue = id === st.id && k === kind ? null : { id, kind: k }; };
    /* au départ rien n'est affiché : le corps se forme dès que son calcul est prêt */
    cue(null, SHAPES[sex] ? sex : 'n'); prepare(st.cue.kind);
    return {
      st, draw, pick, locate,
      /* tier : 0 à 6 ; xp : avancée vers le niveau suivant ; grow : développement de chaque muscle, 0 à 1 */
      evolve({ tier, xp, grow }, now) {
        st.tierT = tier; st.xpT = xp; MUSCLES.forEach((m, i) => { st.growT[i] = i ? (-0.75 + 2.3 * (grow[m] || 0) + 0.05 * tier) * SHAPES[want().kind].grow : 0; });
        if (now) { st.tier = tier; st.xp = xp; st.grow.set(st.growT); }
      },
      burst() { if (!still) st.burst = 0; },
      /* fait exécuter un exercice au personnage ; null : retour debout */
      perform(id) { id = Moves.MOVES[id] ? id : null; if (id === want().id) return; st.g = null; cue(id, want().kind); if (id) turn(Moves.MOVES[id].v[0]); },
      /* silhouette : m, f, sinon neutre ; corpulence de 0 à 4, sans palier : la peau suit en douceur */
      shape(k, fat) { k = SHAPES[k] ? k : 'n'; if (k !== want().kind) cue(want().id, k); if (fat != null) st.fatT = Math.max(0, Math.min(4, +fat || 0)); },
      /* peau et graisse visibles, ou seulement les muscles */
      skin(v) { st.skinT = v ? 1 : 0; },
      xray(v) { st.bonyT = v ? 1 : 0; },
      /* vaisseaux : visibles ou non, et éclat selon la forme cardio, 0 à 1 ; pulse : battements par minute */
      veins(v, fit) { st.veinT = v ? 1 : 0; if (fit != null) st.fitT = fit; }, pulse(bpm) { st.bpmT = Math.max(45, Math.min(200, bpm)); },
      phase: () => st.move && !st.cue ? st.phase : null,
      /* humeur au repos : tired 0 à 1, pant respiration forte 0 à 1, hips mains sur les hanches 0 ou 1 */
      mood(m) { st.mood = Object.assign({ tired: 0, pant: 0, hips: 0 }, m); },
      gesture(k) { if (!still && !want().id) st.g = { k, q: 0 }; },
      /* la tête se tourne vers le muscle touché */
      watch(m) { const v = VIEW[m]; st.lookT = v ? [Math.max(-4, Math.min(30, (142 - v[1]) * 0.3)), Math.cos(v[0]) < 0 ? 46 : 20] : [0, 0]; },
      heat(map) { MUSCLES.forEach((m, i) => { st.heatT[i] = map[m] || 0; }); },
      select(set) { MUSCLES.forEach((m, i) => { st.selT[i] = set.has(m) ? 1 : 0; }); },
      look(m) { const v = VIEW[m]; if (v) { turn(v[0]); st.yT = v[1]; st.zoomT = v[2]; } },
      whole(angle) { if (angle != null) turn(angle); st.yT = 90; st.zoomT = 1; },
      isBack: () => Math.cos(st.rotT) < 0,
      scan() { if (!still) st.scan = 205; },
      active(v) { st.on = v; }
    };
  }
  return { MUSCLES: MUSCLES.slice(1), VIEW, create, geometry, geometryOf, pack, unpack };
})();
