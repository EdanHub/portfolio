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
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* who : nom du muscle, 'neutral' (zone sans muscle, en concurrence), null (ossature, jamais nommée) */
  const tag = who => who === null ? -1 : ID[who];
  function ell(who, c, r, k = 1.6, axis = [0, 1, 0]) {
    const Y = norm(axis), X = norm(cross(Y, [0, 0, 1])), Z = cross(X, Y);
    prims.push({ e: 1, id: tag(who), k, c, r, X, Y, Z });
  }
  function cone(who, a, b, r1, r2, k = 2.5) { prims.push({ e: 0, id: tag(who), k, a, b, r1, r2 }); }
  function along(who, a, b, t, off, r, k = 1.4) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    ell(who, [a[0] + d[0] * t + off[0], a[1] + d[1] * t + off[1], a[2] + d[2] * t + off[2]], r, k, [-d[0], -d[1], -d[2]]);
  }
  const SH = [18.6, 143.5, -1.5], EL = [27.2, 117.5, -2.2], WR = [34.2, 93.5, 1.2], HA = [37.6, 80, 3];
  const HIP = [9.2, 90, 0], KN = [10.8, 49.5, 0.8], AN = [11.6, 9, -2];

  // ossature et zones neutres
  ell('neutral', [0, 170.5, 0.6], [7.3, 10.2, 9.2], 3);
  ell('neutral', [0, 163.2, 3.4], [5.2, 6.4, 6], 3);
  ell('neutral', [0, 166.5, 9.4], [1.1, 2.2, 1.5], 1.6);
  ell('neutral', [7.3, 167.5, -0.3], [0.9, 3, 1.9], 0.8);
  cone('neutral', [0, 150, -1.6], [0, 161, 0.2], 5.9, 5.3, 2.5);
  cone('neutral', [1.2, 148.4, 4.2], [4.3, 160, -1], 1.3, 1.4, 1.2);
  ell(null, [0, 129, -0.4], [15.2, 21, 10], 3);
  ell(null, [0, 107, -0.2], [12.4, 20, 8.2], 5);
  ell(null, [0, 93, -0.6], [13.6, 13, 8.8], 6);
  ell(null, [10.4, 141.6, -1.2], [11.4, 9, 7.2], 5);
  cone(null, [2, 146.4, 4.4], [17, 147, 1.4], 1.5, 1.7, 2.6);
  cone(null, SH, EL, 4.6, 3.5, 2.5);
  cone(null, EL, WR, 3.5, 2.5, 2);
  ell('neutral', EL, [3.4, 3.2, 3.2], 1.6);
  ell('neutral', [35.6, 86.6, 2], [2.2, 6.6, 4], 1.8, [-0.24, 1, -0.06]);
  ell('neutral', [37.8, 77.4, 2.6], [1.7, 7.4, 3.6], 1.6, [-0.2, 1, -0.02]);
  cone('neutral', [35.2, 89, 4.8], [36.2, 80.6, 8.6], 1.5, 1.2, 1.4);
  cone(null, HIP, KN, 8, 5, 3);
  cone(null, KN, AN, 4.6, 3, 2.5);
  ell('neutral', [10.7, 49.8, 3.6], [3.5, 4.4, 3], 1.8);
  ell('neutral', [10.7, 49, -2], [3.8, 3.6, 3.4], 1.6);
  cone('neutral', [11.6, 12, -2], [11.6, 5, -3], 3, 3.1, 1.6);
  cone('neutral', [11.6, 4, -3.4], [13.4, 2.6, 13], 3.3, 2.3, 2.2);
  ell('neutral', [13.4, 2, 12.6], [4.2, 1.9, 5], 1.8, [0, 1, 0]);

  // tronc
  ell('chest', [8.6, 133.4, 5.5], [8.5, 7.4, 4], 1.8, [0.34, 1, 0.2]);
  ell('chest', [13.4, 135.4, 4], [6, 6.6, 4.2], 2.4, [0.5, 1, 0.1]);
  ell('chest', [8.4, 139.4, 3.4], [8, 4.6, 4], 2.6, [0.4, 1, 0.2]);
  cone('traps', [2.4, 157, -3.2], [15, 148, -2.2], 3, 3.1, 3.6);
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
  ell('shoulders', [20.1, 141.4, 2.2], [5, 8, 4.6], 1.1, [-0.42, 1, 0.1]);
  ell('shoulders', [22, 140.8, -1.4], [4.6, 8.6, 5], 1.1, [-0.36, 1, 0]);
  ell('shoulders', [19.4, 141.4, -5], [4.8, 6.8, 3.9], 1.1, [-0.4, 1, -0.1]);
  along('biceps', SH, EL, 0.6, [-0.4, 0, 2.3], [3.2, 8.2, 3.2], 1);
  along('triceps', SH, EL, 0.52, [0.9, 0, -2.7], [3.6, 9.8, 3.4], 1);
  along('triceps', SH, EL, 0.5, [-1.7, 0, -1.9], [2.4, 8.6, 2.9], 1);
  along('forearms', EL, WR, 0.3, [0.9, 0, 0.8], [3.3, 9.4, 3.5], 1.2);
  along('forearms', EL, WR, 0.32, [-1.2, 0, -0.4], [2.8, 9.2, 3.2], 1.2);

  // bassin et jambes
  ell('glutes', [7.4, 90.6, -5.6], [7.6, 8.8, 5.9], 1.8, [0.15, 1, 0]);
  ell('glutes', [11.8, 95, -1.8], [3.9, 8, 5], 3.2, [-0.12, 1, 0]);
  ell('quads', [14, 70, 2.6], [4.6, 17, 5.4], 1.1, [-0.02, 1, 0]);
  ell('quads', [9.9, 72, 5.4], [4.1, 17.5, 4.1], 1, [-0.06, 1, 0]);
  ell('quads', [7.3, 58.4, 3.8], [3.3, 7, 3.8], 1, [0.16, 1, 0]);
  ell('adductors', [4.9, 76.5, 0.4], [4, 12.5, 5.4], 1.2, [-0.2, 1, 0]);
  ell('hamstrings', [7.9, 67, -4.6], [3.9, 16, 4.3], 1, [-0.05, 1, 0]);
  ell('hamstrings', [13.2, 67, -4], [3.7, 16, 4.3], 1, [0.04, 1, 0]);
  ell('calves', [9, 34.4, -3.9], [3.7, 10.4, 4], 1, [-0.03, 1, 0]);
  ell('calves', [13.6, 35.6, -3.4], [3.3, 9.6, 3.7], 1, [0.05, 1, 0]);
  ell('calves', [11.4, 24, -3.6], [3, 10, 2.8], 2);
  ell(null, [12, 32, 1.6], [3.6, 14, 3], 2);

  const out = new Float64Array(3); /* distance, muscle, marge avec le muscle voisin */
  function field(px, py, pz, full) {
    const x = Math.abs(px); let d = 1e3, best = 1e3, bid = 0, second = 1e3;
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i]; let q;
      if (p.e) {
        const dx = x - p.c[0], dy = py - p.c[1], dz = pz - p.c[2], far = Math.max(p.r[0], p.r[1], p.r[2]) + 7;
        if (dx > far || dx < -far || dy > far || dy < -far || dz > far || dz < -far) { if (!full) continue; }
        const a = (dx * p.X[0] + dy * p.X[1] + dz * p.X[2]) / p.r[0], b = (dx * p.Y[0] + dy * p.Y[1] + dz * p.Y[2]) / p.r[1], c = (dx * p.Z[0] + dy * p.Z[1] + dz * p.Z[2]) / p.r[2];
        const k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.hypot(a / p.r[0], b / p.r[1], c / p.r[2]);
        q = k1 < 1e-6 ? -Math.min(p.r[0], p.r[1], p.r[2]) : k0 * (k0 - 1) / k1;
      } else {
        const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2], ax = x - p.a[0], ay = py - p.a[1], az = pz - p.a[2];
        const h = Math.max(0, Math.min(1, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)));
        q = Math.hypot(ax - bx * h, ay - by * h, az - bz * h) - (p.r1 + (p.r2 - p.r1) * h);
      }
      const h = Math.max(p.k - Math.abs(d - q), 0) / p.k; /* union adoucie */
      d = Math.min(d, q) - h * h * p.k * 0.25;
      if (full && p.id >= 0) {
        if (p.id === bid) best = Math.min(best, q);
        else if (q < best) { second = best; best = q; bid = p.id; }
        else if (q < second) second = q;
      }
    }
    out[0] = d; out[1] = bid; out[2] = second - best;
    return d;
  }

  /* ---------- 2. Surface ---------- */
  function buildMesh(cell = 1.2) {
    const nx = Math.ceil(43 / cell) * 2 + 1, ny = Math.ceil(185 / cell) + 1, nz = Math.ceil(36 / cell) + 1;
    const ox = -(nx - 1) / 2 * cell, oy = -2, oz = -16.5, mid = (nx - 1) / 2;
    const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = mid; i < nx; i++) {
      const v = field(ox + i * cell, oy + j * cell, oz + k * cell); F[at(i, j, k)] = v; F[at(nx - 1 - i, j, k)] = v;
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
    const nV = pos.length / 3, P = new Float32Array(pos), N = new Float32Array(pos.length), M = new Float32Array(nV * 2), e = 0.35;
    for (let v = 0; v < nV; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], d = field(x, y, z, true);
      M[v * 2] = out[1]; M[v * 2 + 1] = out[2];
      const g = norm([field(x + e, y, z, true) - d, field(x, y + e, z, true) - d, field(x, y, z + e, true) - d]);
      N[v * 3] = g[0]; N[v * 3 + 1] = g[1]; N[v * 3 + 2] = g[2];
      P[v * 3] -= g[0] * d; P[v * 3 + 1] -= g[1] * d; P[v * 3 + 2] -= g[2] * d;
    }
    return { P, N, M, I: new Uint32Array(idx) };
  }

  /* ---------- 3. Affichage ---------- */
  const VS = `#version 300 es
  in vec3 aP; in vec3 aN; in vec2 aM;
  uniform mat4 uVP; uniform mat3 uR; uniform float uHeat[16]; uniform float uSel[16];
  out vec3 vN; out vec3 vP; out vec3 vV; out float vHeat; out float vSel; out float vEdge; out float vMus;
  void main(){ int id=int(aM.x+.5); vP=aP; vN=uR*aN; vec3 w=uR*(aP-vec3(0.,90.,0.)); vV=normalize(vec3(0.,0.,520.)-w);
    vHeat=uHeat[id]; vSel=uSel[id]; vEdge=aM.y; vMus=id==0?0.:1.; gl_Position=uVP*vec4(aP,1.); }`;
  const FS = `#version 300 es
  precision highp float;
  in vec3 vN; in vec3 vP; in vec3 vV; in float vHeat; in float vSel; in float vEdge; in float vMus;
  uniform float uT; uniform float uScan; uniform float uPulse; out vec4 o;
  vec3 ramp(float h){ vec3 a=vec3(.30,.16,.86), b=vec3(.86,.11,.50), c=vec3(1.,.36,.12), d=vec3(1.,.70,.30);
    return h<.4?mix(a,b,h/.4):h<.75?mix(b,c,(h-.4)/.35):mix(c,d,(h-.75)/.25); }
  void main(){
    vec3 N=normalize(vN); float f=max(dot(N,normalize(vV)),0.); float rim=pow(1.-f,2.2);
    float key=max(dot(N,normalize(vec3(-.45,.6,.7))),0.);
    float y=vP.y*.42; float l=abs(fract(y)-.5)/max(fwidth(y),.0001); float line=(1.-clamp(l,0.,1.))*smoothstep(.9,.25,fwidth(y));
    vec3 ice=vec3(.50,.71,.92);
    float ed=min(vEdge,abs(vP.x)*1.5+(1.-vMus)*9.); /* limite entre muscles, et ligne médiane du corps */
    float seam=smoothstep(.15,1.2,ed), fill=smoothstep(.3,.95,ed);
    vec3 col=vec3(.030,.045,.078)+ice*(.05+.17*key*key)*mix(.3,1.,seam)*mix(.62,1.,vMus);
    col+=ice*line*(.10+.22*key+.45*rim);
    float h=clamp(vHeat,0.,1.);
    vec3 hot=ramp(h)*(.30+.62*key+.25*rim)*mix(.45,1.,seam)+ramp(h)*line*.22;
    col=mix(col,hot,smoothstep(0.,.16,h)*.92*fill);
    vec3 pick=mix(vec3(1.,.33,.10),vec3(1.,.80,.52),key*.6)*(.62+.55*key+.2*rim)*mix(.5,1.,seam)+vec3(1.,.6,.3)*line*(.16+.2*uPulse);
    col=mix(col,pick,smoothstep(.3,.8,vSel)*fill);
    col+=ice*rim*.62*(1.-.55*max(vSel,h));
    float s=abs(vP.y-uScan); col+=ice*exp(-s*s*.35)*.75+ice*smoothstep(26.,0.,uScan-vP.y)*step(vP.y,uScan)*.10;
    o=vec4(col,1.); }`;

  function create(canvas, { onPick, still } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return null;
    const mesh = buildMesh();
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    let prog, U, ready = false;
    function setup() {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      ['aP', 'aN', 'aM'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); gl.useProgram(prog);
      [[mesh.P, 3], [mesh.N, 3], [mesh.M, 2]].forEach(([d, n], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.I, gl.STATIC_DRAW);
      U = Object.fromEntries(['uVP', 'uR', 'uHeat', 'uSel', 'uT', 'uScan', 'uPulse'].map(n => [n, gl.getUniformLocation(prog, n)]));
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); ready = true;
    }
    setup();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
    canvas.addEventListener('webglcontextrestored', setup);

    const st = { rot: 0.35, rotT: 0.35, vel: 0, y: 90, yT: 90, zoom: 1, zoomT: 1, heat: new Float32Array(16), heatT: new Float32Array(16), sel: new Float32Array(16), selT: new Float32Array(16), scan: 400, on: true, free: true, t0: performance.now(), idle: 0 };
    let R = new Float32Array(9), dist = 560, half = 0.175, aspect = 1;
    const cam = () => { const c = Math.cos(st.rot), s = Math.sin(st.rot); return [c, s]; };
    /* rotation autour de y ; caméra en face, à dist cm */
    function matrices() {
      const [c, s] = cam(), w = Math.max(half * aspect, 0.083) / aspect, hf = Math.max(half, w) / st.zoom;
      const f = 1 / hf, n = 60, r = 1200, A = -(r + n) / (r - n), B = -2 * r * n / (r - n);
      R = new Float32Array([c, 0, -s, 0, 1, 0, s, 0, c]);
      return [f, new Float32Array([
        f / aspect * c, 0, A * -s, s,
        0, f, 0, 0,
        f / aspect * s, 0, A * c, -c,
        0, -st.y * f, -dist * A + B, dist])];
    }
    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
      aspect = (canvas.width || 1) / (canvas.height || 1);
    }
    const ease = (a, b, k) => a + (b - a) * k;
    let last = performance.now(), raf = 0;
    function draw(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
      if (!dragging) {
        if (Math.abs(st.vel) > 0.02) { st.rotT += st.vel * dt; st.vel *= Math.exp(-3.2 * dt); }
        st.rot = ease(st.rot, st.rotT + (still ? 0 : Math.sin((now - st.t0) / 2600) * 0.09), 1 - Math.exp(-7 * dt));
      }
      const k = 1 - Math.exp(-6 * dt); st.y = ease(st.y, st.yT, k); st.zoom = ease(st.zoom, st.zoomT, k);
      for (let i = 0; i < 16; i++) { st.heat[i] = ease(st.heat[i], st.heatT[i], 1 - Math.exp(-3 * dt)); st.sel[i] = ease(st.sel[i], st.selT[i], 1 - Math.exp(-11 * dt)); }
      if (st.scan > -30) st.scan -= dt * 150;
      if (!ready) return;
      size(); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const [, VP] = matrices();
      gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniformMatrix3fv(U.uR, false, R); gl.uniform1fv(U.uHeat, st.heat); gl.uniform1fv(U.uSel, st.sel);
      gl.uniform1f(U.uT, now / 1000); gl.uniform1f(U.uScan, st.scan); gl.uniform1f(U.uPulse, still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420));
      gl.drawElements(gl.TRIANGLES, mesh.I.length, gl.UNSIGNED_INT, 0);
    }
    const loop = now => { if (st.on && !document.hidden) draw(now); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    /* Muscle sous le doigt : lancer de rayon sur les triangles, dans le repère du corps */
    function pick(cx, cy) {
      const r = canvas.getBoundingClientRect(), [f] = matrices(), nx = ((cx - r.left) / r.width * 2 - 1) * aspect / f, ny = (1 - (cy - r.top) / r.height * 2) / f, [c, s] = cam();
      const inv = (x, z) => [c * x - s * z, s * x + c * z];
      const [ex, ez] = inv(0, dist), [dx, dz] = inv(nx, -1), E = [ex, st.y, ez], D = [dx, ny, dz], { P, I, M } = mesh; let best = 1e9, hit = 0;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, g = I[t + 2] * 3;
        const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[g] - P[a], P[g + 1] - P[a + 1], P[g + 2] - P[a + 2]];
        const px = D[1] * e2[2] - D[2] * e2[1], py = D[2] * e2[0] - D[0] * e2[2], pz = D[0] * e2[1] - D[1] * e2[0], det = e1[0] * px + e1[1] * py + e1[2] * pz;
        if (det < 1e-9) continue;
        const tx = E[0] - P[a], ty = E[1] - P[a + 1], tz = E[2] - P[a + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = ty * e1[2] - tz * e1[1], qy = tz * e1[0] - tx * e1[2], qz = tx * e1[1] - ty * e1[0], v = (D[0] * qx + D[1] * qy + D[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const w = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det; if (w > 0 && w < best) { best = w; hit = M[I[t] * 2]; }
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
    return {
      st, draw, pick,
      heat(map) { MUSCLES.forEach((m, i) => { st.heatT[i] = map[m] || 0; }); },
      select(set) { MUSCLES.forEach((m, i) => { st.selT[i] = set.has(m) ? 1 : 0; }); },
      look(m) { const v = VIEW[m]; if (v) { turn(v[0]); st.yT = v[1]; st.zoomT = v[2]; } },
      whole(angle) { if (angle != null) turn(angle); st.yT = 90; st.zoomT = 1; },
      isBack: () => Math.cos(st.rotT) < 0,
      scan() { if (!still) st.scan = 205; },
      active(v) { st.on = v; }
    };
  }
  return { MUSCLES: MUSCLES.slice(1), VIEW, create, buildMesh };
})();
