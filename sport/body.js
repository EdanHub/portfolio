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
  float on(float t){ return smoothstep(t-.15,t+.75,uTier); } /* apparition progressive d'un effet */
  vec3 iceOf(){ return mix(vec3(.44,.66,.94),vec3(.60,.90,1.),clamp(uTier/5.,0.,1.)); }
  vec3 gold(){ return vec3(1.,.78,.42); }
  `;
  const VS = COMMON + `
  in vec3 aP; in vec3 aN; in vec2 aM; in vec4 aB; in vec4 aW;
  uniform mat4 uBones[16]; uniform mat4 uVP; uniform mat3 uR; uniform float uHeat[16]; uniform float uSel[16]; uniform float uGrow[16]; uniform float uShell; uniform float uStill; uniform float uBreath; uniform float uGhost;
  out float vHead; out vec3 vW; out vec3 vN; out vec3 vP; out vec3 vV; out float vHeat; out float vSel; out float vEdge; out float vMus;
  void main(){ int id=int(aM.x+.5); vP=aP;
    mat4 K=uBones[int(aB.x+.5)]*aW.x+uBones[int(aB.y+.5)]*aW.y+uBones[int(aB.z+.5)]*aW.z+uBones[int(aB.w+.5)]*aW.w; vN=uR*normalize(mat3(K)*aN);
    /* tête brouillée : en gros blocs, sans visage, avec des tranches qui glissent ; parfois le signal saute */
    float hd=smoothstep(155.5,160.,aP.y)*step(abs(aP.x),13.), tk=uStill>.5?3.:floor(uT*8.), row=floor(aP.y/2.6), jolt=uStill>.5?.25:smoothstep(.60,.78,noise(vec2(uT*.9,7.)));
    float slip=(hash(vec2(row,tk+uGhost*5.))-.5)*step(.74-.5*jolt,hash(vec2(tk*1.3+uGhost,row)));
    vec3 q=mix(aP,(floor(aP/2.6)+.5)*2.6,hd*.86); q.x+=hd*slip*(4.+5.*jolt); vHead=hd;
    float chest=exp(-pow((aP.y-128.)/13.,2.))*step(abs(aP.x),17.);
    vec3 p=(K*vec4(q+aN*((uGrow[id]*smoothstep(.1,3.2,aM.y)+uBreath*chest)*(1.-hd)+uShell),1.)).xyz;
    vec3 w=uR*(p-vec3(0.,90.,0.)); vW=w; vV=normalize(vec3(0.,0.,520.)-w);
    vHeat=uHeat[id]; vSel=uSel[id]; vEdge=aM.y; vMus=id==0?0.:1.; gl_Position=uVP*vec4(p,1.);
    /* signal faible : de fines tranches glissent de côté */
    float band=floor(aP.y/5.), tick=floor(uT*7.), weak=1.-smoothstep(.2,1.4,uTier);
    gl_Position.x+=uGhost*(.008+.02*jolt)*gl_Position.w*uVP[1][1]*.16;
    gl_Position.x+=(1.-uStill)*weak*step(.965,hash(vec2(band,tick)))*(hash(vec2(tick,band))-.5)*.05*gl_Position.w; }`;
  const FS = COMMON + `
  in vec3 vN; in vec3 vP; in vec3 vV; in float vHeat; in float vSel; in float vEdge; in float vMus; in float vHead; in vec3 vW;
  uniform float uScan; uniform float uGhost; uniform float uPulse; uniform float uPass; uniform float uStill; out vec4 o;
  vec3 ramp(float h){ vec3 a=vec3(.30,.16,.86), b=vec3(.86,.11,.50), c=vec3(1.,.36,.12), d=vec3(1.,.70,.30);
    return h<.4?mix(a,b,h/.4):h<.75?mix(b,c,(h-.4)/.35):mix(c,d,(h-.75)/.25); }
  void main(){
    vec3 N=normalize(vN);
    /* facettes plates sur la tête : aucun trait de visage */
    float hd=smoothstep(.35,.65,vHead), tk=uStill>.5?3.:floor(uT*8.); if(hd>0.){ vec3 F=cross(dFdx(vW),dFdy(vW)); float L=length(F); if(L>1e-7){ F/=L; if(dot(F,vV)<0.) F=-F; N=normalize(mix(N,F,hd)); } }
    vec3 cell=floor(vP/2.6); float h1=hash(cell.xy+cell.z*7.3), h2=hash(vec2(h1*91.,floor(tk*.5))), hole=step(.90,h2)*hd;
    if(uPass>2.5){ /* images fantômes décalées de la tête */
      if(vHead<.5) discard; float g=pow(1.-abs(dot(N,normalize(vV))),1.2); o=vec4((uGhost>0.?vec3(.10,.62,.86):vec3(.42,.20,.86))*(.12+.5*g)*step(h2,.8),0.); return; }
    float f=abs(dot(N,normalize(vV))), rim=pow(1.-f,2.2);
    vec3 ice=iceOf(), edgeC=mix(ice,gold(),on(5.6)*.75);
    if(uPass>.5&&uPass<1.5&&hole>.5) discard;
    float y=vP.y*.42, l=abs(fract(y)-.5)/max(fwidth(y),.0001), line=(1.-clamp(l,0.,1.))*smoothstep(.9,.25,fwidth(y));
    float ed=min(vEdge,abs(vP.x)*1.5+(1.-vMus)*9.); /* limite entre muscles, et ligne médiane du corps */
    if(uPass<.5){ /* face cachée, vue à travers le corps */
      o=vec4(ice*(line*.16+rim*.10+.012),0.); return; }
    if(uPass>1.5){ /* halo : une enveloppe un peu plus grande que le corps */
      float wisp=noise(vec2(atan(vP.x,vP.z)*3.,vP.y*.07-uT*.8)); float a=pow(1.-f,1.4)*(.10+.55*on(4.6)*wisp+.5*on(5.6)*wisp);
      o=vec4(mix(ice,gold(),on(5.6)*.8)*a*on(2.7)*(.35+.65*wisp),0.); return; }
    float key=max(dot(N,normalize(vec3(-.45,.6,.7))),0.);
    float seam=smoothstep(.15,1.2,ed), fill=smoothstep(.3,.95,ed);
    float solid=.46; /* part opaque : le reste laisse voir l'arrière */
    vec3 col=vec3(.016,.026,.050)+ice*(.035+.16*key*key)*mix(.35,1.,seam)*mix(.62,1.,vMus);
    col+=ice*line*(.12+.22*key+.45*rim);
    /* trame verticale fine, puis signal qui se stabilise */
    float gx=vP.x*.42, gl=(1.-clamp(abs(fract(gx)-.5)/max(fwidth(gx),.0001),0.,1.))*smoothstep(.5,.15,fwidth(gx)); col+=ice*gl*.10*on(1.7);
    float weak=(1.-smoothstep(.2,1.4,uTier))*(1.-uStill); float drop=step(.72,noise(vec2(vP.y*.35,uT*1.6))); col*=1.-weak*.42*drop; solid*=1.-weak*.3*drop;
    /* circuits le long des limites musculaires, puis courant qui y circule */
    float vein=exp(-ed*ed*9.)*vMus, flow=pow(.5+.5*sin(vP.y*.20-uT*(1.6+uTier*.5)),6.);
    col+=edgeC*vein*(.30*on(.6)+on(1.6)*(.25+1.25*flow)*(.7+uTier*.12));
    /* plasma : filaments qui remontent sur la peau */
    float pl=noise(vec2(atan(vP.x,vP.z)*4.+noise(vP.xy*.06+uT*.2)*3.,vP.y*.11-uT*.55)); pl=pow(1.-abs(pl*2.-1.),9.);
    col+=mix(ice,gold(),on(5.6)*.6)*pl*on(4.4)*(.45+.35*key);
    float h=clamp(vHeat,0.,1.), hw=smoothstep(0.,.16,h)*.94*fill;
    vec3 hot=ramp(h)*(.34+.62*key+.30*rim)*mix(.45,1.,seam)+ramp(h)*line*.26; col=mix(col,hot,hw); solid=mix(solid,.80,hw);
    vec3 pk=mix(vec3(1.,.33,.10),vec3(1.,.80,.52),key*.6)*(.62+.55*key+.2*rim)*mix(.5,1.,seam)+vec3(1.,.6,.3)*line*(.16+.2*uPulse);
    float sw=smoothstep(.3,.8,vSel)*fill; col=mix(col,pk,sw); solid=mix(solid,.86,sw);
    col+=edgeC*rim*(.62+.13*uTier)*(1.-.5*max(sw,hw));
    /* cœur du réacteur */
    float bars=step(.80,hash(vec2(floor(vP.y/1.3),tk))); vec3 hc=ice*(.05+.30*key*key+.20*h2*h2+.16*line+.42*bars*(.4+.6*h1)+.5*rim*(.5+h1)); hc=mix(hc,mix(ice,gold(),.5)*(.12+.5*key+.4*bars),on(5.2)*.6);
    col=mix(col,hc,hd); solid=mix(solid,.62,hd);
    float core=length(vP-vec3(0.,131.,9.)); col+=mix(ice,gold(),on(5.6))*exp(-core*core*.030)*on(3.6)*(.75+.25*sin(uT*2.4));
    /* balayage régulier, balayage d'analyse, onde de montée en niveau */
    float sweep=mod(vP.y-uT*34.,230.); col+=ice*exp(-sweep*.16)*.16*(1.-uStill);
    float s=abs(vP.y-uScan); col+=ice*exp(-s*s*.35)*.85+ice*smoothstep(26.,0.,uScan-vP.y)*step(vP.y,uScan)*.12;
    float b=length(vP-vec3(0.,131.,0.))-uBurst*150.; col+=mix(vec3(1.,.55,.22),gold(),on(3.))*exp(-b*b*.010)*step(0.,uBurst)*(1.4+uTier*.25)*smoothstep(1.5,.6,uBurst);
    o=vec4(col,solid); }`;

  /* Disques : socle de projection (son arc montre l'XP) et anneaux en orbite */
  const DVS = COMMON + `
  in vec2 aQ; uniform mat4 uVP; uniform mat4 uM; out vec2 q; void main(){ q=aQ; gl_Position=uVP*uM*vec4(aQ.x,0.,aQ.y,1.); }`;
  const DFS = COMMON + `
  in vec2 q; uniform float uKind; uniform float uXp; uniform float uSeed; uniform float uStill; out vec4 o;
  float ring(float r,float at,float w){ float d=abs(r-at)/max(fwidth(r),w); return 1.-clamp(d,0.,1.); }
  void main(){ float r=length(q); if(r>1.) discard; float a=atan(q.x,q.y)/6.2832+.5; vec3 ice=iceOf(), c=vec3(0.); float spin=uT*(1.-uStill);
    if(uKind<.5){
      c+=ice*exp(-r*r*9.)*(.20+.05*uTier);
      c+=ice*ring(r,.60,.008)*.28;
      float done=step(a,uXp); vec3 th=mix(vec3(.48,.28,.92),mix(vec3(.88,.20,.54),vec3(1.,.62,.25),smoothstep(.4,1.,a)),smoothstep(0.,.5,a));
      c+=mix(ice*.16,th*1.5,done)*ring(r,.72,.028);
      float tk=step(.5,fract(a*48.+spin*.05)); c+=ice*ring(r,.82,.012)*tk*.45*on(.6);
      c+=ice*ring(r,.92,.010)*step(.62,fract(a*6.-spin*.04))*.8*on(1.6);
      c+=mix(ice,gold(),.5)*ring(r,.97,.010)*step(.8,fract(a*3.+spin*.09))*on(3.6);
      float w=uBurst*1.1; c+=vec3(1.,.62,.28)*exp(-pow((r-w)*14.,2.))*step(0.,uBurst)*smoothstep(1.2,.3,uBurst)*1.6;
      c*=smoothstep(1.,.9,r);
    } else {
      float dash=.35+.65*step(.18,fract(a*(5.+floor(uSeed*7.))+spin*(.05+.03*uSeed))), comet=pow(fract(a-spin*(.11+.05*uSeed)),5.);
      c=mix(ice,gold(),on(5.6)*.7)*(ring(r,.95,.006)*dash*.55+ring(r,.95,.016)*comet*1.5);
    }
    o=vec4(c,0.); }`;
  /* Particules qui montent du socle */
  const PVS = COMMON + `
  in vec4 aS; uniform mat4 uVP; uniform float uPx; uniform float uStill; out float vA;
  void main(){ float life=fract(aS.x+uT*(.05+.07*aS.w)), b=uBurst>=0.?uBurst:0.; float y=life*(150.+uTier*9.)+b*60.*aS.w; float ang=aS.z*6.2832+uT*(.25+.3*aS.w)+life*2.; float rad=(13.+aS.y*26.)*(1.-life*.35)+b*46.*aS.y;
    float shown=step(aS.x*.999,clamp((uTier-.6)/5.2,0.,1.)*.95+(uBurst>=0.?.5:0.));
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

  function create(canvas, { onPick, still, onFrame } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return null;
    const mesh = buildMesh();
    /* triangles de la tête à la fin, pour pouvoir les dessiner seuls */
    const isHead = t => mesh.P[mesh.I[t] * 3 + 1] > 154 && Math.abs(mesh.P[mesh.I[t] * 3]) < 13, order = [[], []]; for (let t = 0; t < mesh.I.length; t += 3) order[isHead(t) ? 1 : 0].push(mesh.I[t], mesh.I[t + 1], mesh.I[t + 2]);
    const headAt = order[0].length, headN = order[1].length; mesh.I = new Uint32Array(order[0].concat(order[1]));
    const skin = Moves.bind(mesh.P, mesh.I), gear = gearMesh(), REST = Moves.rest();
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const program = (vs, fs, attrs, unis) => {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return { p, u: Object.fromEntries(['uT', 'uTier', 'uBurst', 'uVP', 'uStill', ...unis].map(n => [n, gl.getUniformLocation(p, n)])) };
    };
    const vao = (parts, index) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      parts.forEach(([d, n], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
      if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
      return v;
    };
    const DOTS = 320; let B, D, Q, E, ready = false;
    function setup() {
      B = program(VS, FS, ['aP', 'aN', 'aM', 'aB', 'aW'], ['uR', 'uHeat', 'uSel', 'uGrow', 'uShell', 'uScan', 'uPulse', 'uPass', 'uBones', 'uBreath', 'uGhost']); B.v = vao([[mesh.P, 3], [mesh.N, 3], [mesh.M, 2], [skin.B, 4], [skin.K, 4]], mesh.I);
      E = program(GVS, GFS, ['aP', 'aN'], ['uR', 'uM', 'uKind', 'uShow']); E.v = vao([[gear.P, 3], [gear.N, 3]]);
      D = program(DVS, DFS, ['aQ'], ['uM', 'uKind', 'uXp', 'uSeed']); D.v = vao([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]]);
      Q = program(PVS, PFS, ['aS'], ['uPx']); Q.v = vao([[Float32Array.from({ length: DOTS * 4 }, () => Math.random()), 4]]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); ready = true;
    }
    setup();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
    canvas.addEventListener('webglcontextrestored', setup);

    const arr = () => new Float32Array(16);
    const st = { rot: 0.35, rotT: 0.35, vel: 0, y: 90, yT: 90, zoom: 1, zoomT: 1, heat: arr(), heatT: arr(), sel: arr(), selT: arr(), grow: arr(), growT: arr(), tier: 0, tierT: 0, xp: 0, xpT: 0, burst: -1, scan: 400, on: true, t0: performance.now(), move: null, since: 0, hold: null, bones: new Float32Array(REST), from: null, way: null, dur: 0.5, mix: 1, show: 0, old: [], calm: 0, phase: 0, gear: [], px: 0, b: 0, spin: 0, seen: 0.35, tired: 0, hips: 0, mood: { tired: 0, hips: 0, pant: 0 }, look: [0, 0], lookT: [0, 0], g: null, next: 5, last: '' };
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
      if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
      aspect = (canvas.width || 1) / (canvas.height || 1);
    }
    const ease = (a, b, k) => a + (b - a) * k;
    /* disque de rayon r, à la hauteur y, incliné de tx et tz radians */
    const disc = (r, y, tx, tz) => { const a = Math.cos(tx), b = Math.sin(tx), c = Math.cos(tz), d = Math.sin(tz); return new Float32Array([r * c, r * d, 0, 0, -d, c * a, b, 0, r * d * b, -r * c * b, r * a, 0, 0, y, 0, 1]); };
    /* posture au repos : humeur, élan de rotation et gestes, tirés au hasard toutes les 6 à 12 secondes */
    const IDLE = ['roll', 'hand', 'flex', 'shake', 'neck', 'guard'];
    function alive(dt, k) {
      const M = st.mood; st.b += dt * (1.5 + 2.2 * M.pant); st.tired = ease(st.tired, M.tired, k * 0.4); st.hips = ease(st.hips, M.hips, k * 0.4); st.look = st.look.map((v, i) => ease(v, st.lookT[i], k * 0.6));
      const turn = dt ? (st.rot - st.seen) / dt : 0; st.seen = st.rot; st.spin = ease(st.spin, Math.max(-1.6, Math.min(1.6, turn * 0.35)), 1 - Math.exp(-4 * dt));
      if (still) return Moves.idle({ s: 1.2, b: 0, tired: st.tired, hips: st.hips });
      const s = (last - st.t0) / 1000;
      if (st.g && (st.g.q += dt / Moves.GESTURES[st.g.k].d) >= 1) { st.g = null; st.next = s + 6 + Math.random() * 6; }
      if (!st.g && !st.move && s > st.next) { const l = IDLE.filter(x => x !== st.last && !(M.hips && x !== 'neck') && !(M.tired > 0.5 && ['guard', 'flex', 'shake'].includes(x)) && !(st.lookT[1] && ['hand', 'flex', 'guard'].includes(x))); st.last = l[Math.floor(Math.random() * l.length)]; st.g = { k: st.last, q: 0 }; }
      return Moves.idle({ s, b: st.b, tired: st.tired, hips: st.hips, spin: st.spin, look: st.look, g: st.g });
    }
    let last = performance.now(), raf = 0;
    function draw(now) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
      if (!dragging) {
        if (Math.abs(st.vel) > 0.02) { st.rotT += st.vel * dt; st.vel *= Math.exp(-3.2 * dt); }
        st.rot = ease(st.rot, st.rotT + (still ? 0 : Math.sin((now - st.t0) / 2600) * 0.09), 1 - Math.exp(-7 * dt));
      }
      const box = st.move && Moves.extent(st.move); if (box) { const base = Math.max(half, Math.max(half * aspect, 0.083) / aspect); st.yT = box.y; st.zoomT = Math.min(1.7, base * 560 * 0.95 / Math.max(box.h, box.w / aspect)); }
      /* demi-tour : le corps se redresse en chemin, on recule pour garder la tête dans le cadre */
      const wide = st.way && st.way.turn > 0.55 && st.mix < 0.5, yT = wide ? 92 : st.yT, zT = wide ? Math.min(0.95, st.zoomT) : st.zoomT;
      st.px = ease(st.px, box ? box.x : 0, 1 - Math.exp(-6 * dt));
      const k = 1 - Math.exp(-6 * dt), slow = 1 - Math.exp(-2.2 * dt); st.y = ease(st.y, yT, wide ? 2 * k - k * k : k); st.zoom = ease(st.zoom, zT, wide ? 2 * k - k * k : k); st.tier = ease(st.tier, st.tierT, slow); st.xp = ease(st.xp, st.xpT, slow);
      for (let i = 0; i < 16; i++) { st.heat[i] = ease(st.heat[i], st.heatT[i], 1 - Math.exp(-3 * dt)); st.sel[i] = ease(st.sel[i], st.selT[i], 1 - Math.exp(-11 * dt)); st.grow[i] = ease(st.grow[i], st.growT[i], slow); }
      if (st.scan > -30) st.scan -= dt * 150;
      if (st.burst >= 0) { st.burst += dt; if (st.burst > 1.6) st.burst = -1; }
      /* mouvement montré : le corps passe d'une pose à l'autre, l'ancien matériel s'efface, le nouveau apparaît une fois en place */
      st.calm = ease(st.calm, st.move ? 1 : 0, k);
      let want = REST; st.gear = []; if (!st.move) want = Moves.solve(alive(dt, k)).M; else st.seen = st.rot;
      if (st.move) { const c = st.hold === null ? Moves.clockOf(st.move, Math.max(0, now - st.since) / 1000, still) : { t: st.hold, k: 0, e: 1 }, r = Moves.solve(st.move.f(c.t)); want = r.M; st.phase = c.k; st.gear = st.move.g(r.J, c.t); st.heat.forEach((v, i) => { st.heat[i] = ease(v, st.heatT[i] * c.e, 1 - Math.exp(-5 * dt)); }); }
      if (st.from && !st.way) { st.way = Moves.leave(st.from, want); st.dur = 0.5 + 0.35 * st.way.turn; st.since = now + st.dur * 900; }
      st.mix = still ? 1 : Math.min(1, st.mix + dt / st.dur);
      if (st.mix < 1 && st.way) Moves.between(st.way, want, st.mix * st.mix * (3 - 2 * st.mix), st.bones); else { st.bones.set(want); st.from = st.way = null; }
      if (st.from) { st.show = Math.max(0, st.show - dt * 7); st.gear = st.show ? st.old : []; } else { st.show = still ? 1 : Math.min(1, st.show + dt * 5); st.old = st.gear; }
      if (!ready) return;
      size(); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const [, VP] = matrices(), T = ((now - st.t0) / 1000) % 3600;
      const use = P => { gl.useProgram(P.p); gl.bindVertexArray(P.v); gl.uniform1f(P.u.uT, still ? 4 : T); gl.uniform1f(P.u.uTier, st.tier); gl.uniform1f(P.u.uBurst, st.burst); gl.uniform1f(P.u.uStill, still ? 1 : 0); gl.uniformMatrix4fv(P.u.uVP, false, VP); };
      use(B); const u = B.u; gl.uniformMatrix4fv(u.uBones, false, st.bones);
      gl.uniformMatrix3fv(u.uR, false, R); gl.uniform1fv(u.uHeat, st.heat); gl.uniform1fv(u.uSel, st.sel); gl.uniform1fv(u.uGrow, st.grow); gl.uniform1f(u.uBreath, still || st.move ? 0 : 0.45 + 0.45 * Math.sin(st.b)); gl.uniform1f(u.uGhost, 0); gl.uniform1f(u.uScan, st.scan); gl.uniform1f(u.uPulse, still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420));
      const body = (pass, shell, face) => { gl.cullFace(face); gl.uniform1f(u.uPass, pass); gl.uniform1f(u.uShell, shell); gl.drawElements(gl.TRIANGLES, mesh.I.length, gl.UNSIGNED_INT, 0); };
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthMask(true); body(0, 0, gl.FRONT);
      if (st.tier > 2.5) body(2, 1.6 + st.tier * 0.45 + (still ? 0 : Math.sin(T * 1.7) * 0.4), gl.FRONT);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(false); gl.uniform1f(u.uPass, 3); gl.uniform1f(u.uShell, 0); gl.cullFace(gl.BACK);
      [-1, 1].forEach(g => { gl.uniform1f(u.uGhost, g); gl.drawElements(gl.TRIANGLES, headN, gl.UNSIGNED_INT, headAt * 4); }); gl.uniform1f(u.uGhost, 0); gl.depthMask(true);
      body(1, 0, gl.BACK);
      gl.disable(gl.CULL_FACE);
      if (st.gear.length) { use(E); gl.uniformMatrix3fv(E.u.uR, false, R); gl.uniform1f(E.u.uShow, st.show); st.gear.forEach(g => { gl.uniform1f(E.u.uKind, g.k); gl.uniformMatrix4fv(E.u.uM, false, gearMat(g)); gl.drawArrays(gl.TRIANGLES, ...gear.part[g.t]); }); }
      gl.depthMask(false);
      use(D); const ring = (kind, seed, m) => { gl.uniform1f(D.u.uKind, kind); gl.uniform1f(D.u.uSeed, seed); gl.uniformMatrix4fv(D.u.uM, false, m); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      gl.uniform1f(D.u.uXp, st.xp); ring(0, 0, disc(46 + 40 * st.calm, 0.4, 0, 0));
      /* les anneaux s'effacent pendant une démonstration */
      const w = still ? 0 : T, up = x => Math.max(0, Math.min(1, st.tier - x)) * (1 - st.calm);
      if (st.tier > 2.6) ring(1, 0.2, disc(47 * up(2.6) + 0.1, 112, 0.20 + Math.sin(w * 0.5) * 0.05, 0.12));
      if (st.tier > 3.6) ring(1, 0.6, disc(43 * up(3.6) + 0.1, 128, -0.24, 0.30 + Math.sin(w * 0.4) * 0.06));
      if (st.tier > 4.6) ring(1, 0.9, disc(52 * up(4.6) + 0.1, 96, 0.30, -0.22));
      if (st.tier > 5.6) ring(1, 0.4, disc(30 * up(5.6) + 0.1, 186, 0.10, Math.sin(w * 0.6) * 0.08));
      if (st.tier > 0.6 || st.burst >= 0) { use(Q); gl.uniform1f(Q.u.uPx, canvas.height / 420 * Math.sqrt(st.zoom)); gl.drawArrays(gl.POINTS, 0, DOTS); }
      gl.depthMask(true); gl.bindVertexArray(null);
      if (onFrame) onFrame();
    }
    /* point du muscle à désigner, sur le côté voulu du corps : position à l'écran en pixels, et visible ou non */
    const spots = {};
    MUSCLES.forEach((m, id) => {
      if (!id) return; const v = VIEW[m], dx = Math.sin(v[0]), dz = Math.cos(v[0]); let n = 0, cx = 0, cy = 0, cz = 0;
      const { P, N, M } = mesh, ok = i => M[i * 2] === id && P[i * 3] > 0.5 && N[i * 3] * 0.2 + N[i * 3 + 2] * Math.sign(dz) > 0.3;
      for (let i = 0; i < M.length / 2; i++) if (ok(i)) { n++; cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2]; }
      cx /= n; cy /= n; cz /= n; let best = 1e9; for (let i = 0; i < M.length / 2; i++) if (ok(i)) { const d = Math.hypot(P[i * 3] - cx, P[i * 3 + 1] - cy, P[i * 3 + 2] - cz); if (d < best) { best = d; spots[m] = { i, p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]] }; } }
    });
    /* position d'un point de la surface dans la posture affichée */
    function posed(i, out, o = 0) {
      const { P } = mesh, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], b = st.bones; let X = 0, Y = 0, Z = 0;
      for (let q = 0; q < 4; q++) { const w = skin.K[i * 4 + q], j = skin.B[i * 4 + q] * 16; if (!w) continue; X += w * (b[j] * x + b[j + 4] * y + b[j + 8] * z + b[j + 12]); Y += w * (b[j + 1] * x + b[j + 5] * y + b[j + 9] * z + b[j + 13]); Z += w * (b[j + 2] * x + b[j + 6] * y + b[j + 10] * z + b[j + 14]); }
      out[o] = X; out[o + 1] = Y; out[o + 2] = Z; return out;
    }
    const twin = {}; Object.entries(spots).forEach(([m, s]) => { const { P } = mesh; let best = 1e9; for (let i = 0; i < P.length / 3; i++) { const d = Math.hypot(P[i * 3] + s.p[0], P[i * 3 + 1] - s.p[1], P[i * 3 + 2] - s.p[2]); if (d < best) { best = d; twin[m] = i; } } });
    function locate(m, side) {
      const s = spots[m]; if (!s || !VPm) return null; const [c, sn] = cam(); let bestS = null;
      [1, -1].forEach(k => { const [x, y, z] = posed(k > 0 ? s.i : twin[m], []), w = x * VPm[3] + z * VPm[11] + VPm[15], nz = -sn * s.n[0] * k + c * s.n[2], px = ((x * VPm[0] + z * VPm[8]) / w * 0.5 + 0.5) * canvas.clientWidth, q = { x: px, y: (0.5 - (y * VPm[5] + VPm[13]) / w * 0.5) * canvas.clientHeight, seen: nz > 0.05 }; if (!bestS || (side > 0 ? q.x > bestS.x : q.x < bestS.x)) bestS = q; });
      return bestS;
    }
    const loop = now => { if (st.on && !document.hidden) draw(now); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    /* Muscle sous le doigt : lancer de rayon sur les triangles, dans le repère du corps */
    function pick(cx, cy) {
      const r = canvas.getBoundingClientRect(), [f] = matrices(), nx = ((cx - r.left) / r.width * 2 - 1) * aspect / f, ny = (1 - (cy - r.top) / r.height * 2) / f, [c, s] = cam();
      const inv = (x, z) => [c * x - s * z, s * x + c * z];
      const [ex, ez] = inv(0, dist), [dx, dz] = inv(nx, -1), E = [ex, st.y, ez], D = [dx, ny, dz], { I, M } = mesh, P = new Float32Array(mesh.P.length); for (let i = 0; i < P.length / 3; i++) posed(i, P, i * 3); let best = 1e9, hit = 0;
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
      st, draw, pick, locate,
      /* tier : 0 à 6 ; xp : avancée vers le niveau suivant ; grow : développement de chaque muscle, 0 à 1 */
      evolve({ tier, xp, grow }, now) {
        st.tierT = tier; st.xpT = xp; MUSCLES.forEach((m, i) => { st.growT[i] = i ? -0.75 + 2.3 * (grow[m] || 0) + 0.05 * tier : 0; });
        if (now) { st.tier = tier; st.xp = xp; st.grow.set(st.growT); }
      },
      burst() { if (!still) st.burst = 0; },
      /* fait exécuter un exercice au personnage ; null : retour debout */
      perform(id) { const m = id ? Moves.MOVES[id] || null : null; if (m === st.move) return; st.from = new Float32Array(st.bones); st.way = st.g = null; st.mix = 0; st.move = m; st.since = performance.now() + 500; st.hold = null; if (m) turn(m.v[0]); },
      phase: () => st.move ? st.phase : null,
      /* humeur au repos : tired 0 à 1, pant respiration forte 0 à 1, hips mains sur les hanches 0 ou 1 */
      mood(m) { st.mood = Object.assign({ tired: 0, pant: 0, hips: 0 }, m); },
      gesture(k) { if (!still && !st.move) st.g = { k, q: 0 }; },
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
  return { MUSCLES: MUSCLES.slice(1), VIEW, create, buildMesh };
})();
