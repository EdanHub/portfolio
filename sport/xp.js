/* Barre d'XP dessinée sur <canvas class="xp">. Son énergie suit le rang (0 à 6) et grandit à chaque niveau du rang :
   0 barre qui vacille ; 1 reflet ; 2 arcs électriques ; 3 étincelles et halo ; 4 cœur en orbite ; 5 flammes ; 6 or en fusion. */
'use strict';
const XP = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HUES = [['#4C63CF', '#7A4BEA'], ['#5B33D6', '#D91E7E'], ['#5B33D6', '#D91E7E', '#FF5C1F'], ['#5B33D6', '#D91E7E', '#FF5C1F', '#FFB34D'], ['#8A2BD0', '#E8286F', '#FF6A28', '#FFD08A'], ['#D91E7E', '#FF5C1F', '#FFB34D', '#FFF0CF'], ['#FF7A1F', '#FFB63F', '#FFE29A', '#FFFFFF']];
  let val = 0, run = null, flash = 0, preview = null, last = performance.now();
  const bits = new WeakMap();
  const wave = (x, t) => 0.5 + 0.28 * Math.sin(x * 0.11 - t * 3.1) + 0.22 * Math.sin(x * 0.23 + t * 4.7) + 0.16 * Math.sin(x * 0.047 - t * 1.9);
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

  function draw(c, t, dt) {
    const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; const dpr = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const l = levelOf(val), T = preview ?? rankAt(l), k = preview !== null ? 1 : T === 6 ? Math.min(1, (l - 31) / 10) : ((l - 1) % 5) / 4, p = preview !== null ? 0.72 : within(val);
    const big = c.classList.contains('big'), bh = big ? 14 : 8, y = h - bh - (big ? 14 : 9), sk = bh * 0.7, x0 = 1, W = w - 2 - sk, head = x0 + Math.max(p * W, 3), hy = y + bh / 2, hues = HUES[T], tip = hues[hues.length - 1];
    const slab = (a, b) => { g.beginPath(); g.moveTo(a + sk, y); g.lineTo(b + sk, y); g.lineTo(b, y + bh); g.lineTo(a, y + bh); g.closePath(); };
    const N = big ? 24 : 20, cells = (from, to) => { g.beginPath(); for (let i = 0; i < N; i++) { const a = Math.max(from, x0 + W * i / N), b = Math.min(to, x0 + W * (i + 1) / N - 2); if (b > a) { g.moveTo(a + sk, y); g.lineTo(b + sk, y); g.lineTo(b, y + bh); g.lineTo(a, y + bh); g.closePath(); } } };
    g.fillStyle = '#182235'; cells(x0, x0 + W); g.fill();

    const grad = g.createLinearGradient(x0, 0, Math.max(head + sk, 40), 0); hues.forEach((c2, i) => grad.addColorStop(i / (hues.length - 1), c2));
    /* flammes, derrière la barre */
    if (T >= 5) { g.globalCompositeOperation = 'lighter'; [[1, 0.34], [0.6, 0.5]].forEach(([s, a], n) => { const up = g.createLinearGradient(0, y - bh * 1.5, 0, y + 2); up.addColorStop(0, rgba(tip, 0)); up.addColorStop(1, rgba(hues[n + 1], a)); g.fillStyle = up; g.beginPath(); g.moveTo(x0 + sk, y + 2); for (let x = 0; x <= head - x0; x += 3) g.lineTo(x0 + sk + x, y - wave(x * (1 + n * 0.5), t * (1.2 + n)) * bh * (1.1 + 0.5 * k + (T - 5) * 0.2) * s * Math.min(1, x / 24)); g.lineTo(head + sk, y + 2); g.closePath(); g.fill(); }); g.globalCompositeOperation = 'source-over'; }
    g.save(); g.shadowColor = rgba(tip, 0.9); g.shadowBlur = (3 + T * 2.4 + k * 3) * dpr * (T >= 3 ? 0.85 + 0.25 * Math.sin(t * 3.4) : 1);
    g.globalAlpha = T === 0 ? 0.74 + 0.26 * Math.min(1, Math.abs(Math.sin(t * 5.3) + Math.sin(t * 12.7))) * (0.5 + k / 2) + 0.1 * k : 1; g.fillStyle = grad;
    if (T >= 4) slab(x0, head); else cells(x0, head); g.fill(); g.restore();

    g.globalCompositeOperation = 'lighter';
    g.save(); slab(x0, head); g.clip();
    if (T >= 1) for (let i = 0, n = 1 + (T >> 1); i < n; i++) { const r = 26 + T * 6, x = ((t * (46 + T * 13) + i * (W + 60) / n) % (W + 60)) - 30, s = g.createLinearGradient(x - r, 0, x + r * 0.35, 0); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.85, `rgba(255,255,255,${0.28 + 0.05 * T + 0.12 * k})`); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(x - r, y, r * 1.4, bh); }
    if (T >= 5) for (let x = 0; x < head; x += 4) { g.fillStyle = `rgba(255,236,200,${0.42 * Math.pow(wave(x * 1.7, t * 0.9), 4)})`; g.fillRect(x, y, 4, bh); }
    g.restore();
    /* arcs électriques : tracé brisé, renouvelé une quinzaine de fois par seconde */
    if (T >= 2 && T < 5 && head > 20) for (let a = 0, n = T - 1; a < n; a++) {
      let s = (Math.floor(t * 15 + a * 0.37) * 7919 + a * 104729) >>> 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      if (rnd() > 0.45 + 0.14 * T + 0.2 * k) continue; const from = rnd() * head * 0.6, to = T > 2 || k > 0.5 ? head + sk : from + (head - from) * (0.5 + rnd() / 2), amp = bh * (0.55 + 0.16 * T);
      g.strokeStyle = rgba(a % 2 ? '#BFE0FF' : '#FFE9D6', 0.75); g.lineWidth = big ? 1.4 : 1; g.beginPath(); g.moveTo(x0 + from, hy); for (let x = from + 6; x < to; x += 5 + rnd() * 8) g.lineTo(x0 + x, hy + (rnd() - 0.5) * 2 * amp); g.lineTo(x0 + to, hy); g.stroke();
    }
    /* halo et cœur, au bout de la barre */
    const hx = head + sk / 2, glow = (r, a, col = tip) => { const q = g.createRadialGradient(hx, hy, 0, hx, hy, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(hx - r, hy - r, r * 2, r * 2); };
    glow(bh * (0.9 + T * 0.22 + k * 0.25) * (1 + 0.12 * Math.sin(t * 4)), 0.35 + T * 0.07);
    if (T >= 4) { glow(bh * 0.62, 1, '#FFFFFF'); for (let i = 0; i < (T >= 6 ? 2 : 1); i++) { g.save(); g.translate(hx, hy); g.rotate(0.5 + i * 1.6 + Math.sin(t) * 0.2); g.scale(1, 0.36); g.strokeStyle = rgba(T >= 6 ? '#FFE29A' : '#BFE0FF', 0.35); g.lineWidth = 1; g.beginPath(); g.arc(0, 0, bh * 1.15, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = big ? 2.4 : 1.6; const o = t * (3.4 + i); g.beginPath(); g.arc(0, 0, bh * 1.15, o, o + 1.1); g.stroke(); g.restore(); } }
    if (T >= 6) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * 0.4, r = bh * (1 + 0.5 * Math.sin(t * 3 + i * 2.1)) * (i % 2 ? 0.8 : 1.5), q = g.createLinearGradient(hx, hy, hx + Math.cos(a) * r, hy + Math.sin(a) * r); q.addColorStop(0, 'rgba(255,240,200,.8)'); q.addColorStop(1, 'rgba(255,200,100,0)'); g.strokeStyle = q; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * r, hy + Math.sin(a) * r); g.stroke(); }
    /* étincelles */
    if (!still) {
      let P = bits.get(c); if (!P) bits.set(c, P = []);
      const rate = (T < 1 ? 0 : [0, 3, 7, 16, 18, 22, 32][T] * (0.7 + 0.6 * k)) + (run ? 46 : 0) + flash * 130;
      for (let n = rate * dt + Math.random(); n > 1 && P.length < 130; n--) { const any = T >= 5 && Math.random() < 0.55, a = -Math.PI * Math.random(), v = (14 + T * 7 + flash * 60) * (0.4 + Math.random()); P.push({ x: any ? x0 + sk + Math.random() * (head - x0) : hx, y: any ? y : hy, u: any ? (Math.random() - 0.5) * 14 : Math.cos(a) * v, v: any ? -12 - Math.random() * 24 : Math.sin(a) * v, a: 1, f: 0.9 + Math.random() * 1.4, s: 0.6 + Math.random() * (big ? 1.5 : 1) }); }
      for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.a -= dt * q.f; if (q.a <= 0) { P.splice(i, 1); continue; } q.x += q.u * dt; q.y += q.v * dt; q.v += (T >= 5 ? 4 : 46) * dt; g.fillStyle = rgba(q.a > 0.65 ? '#FFFFFF' : tip, q.a); g.fillRect(q.x - q.s, q.y - q.s, q.s * 2, q.s * 2); }
    }
    if (flash > 0) { g.fillStyle = `rgba(255,255,255,${0.85 * flash})`; slab(x0, x0 + W); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; flash = Math.max(0, flash - dt * 1.5);
    if (run) {
      const q = Math.min(1, (now - run.t0) / run.ms), e = 1 - Math.pow(1 - q, 2.4), was = levelOf(val); val = run.from + (run.to - run.from) * e; if (q === 1) val = run.to;
      const l = levelOf(val); if (l > was) { flash = 1; run.level(l, was); } run.step(e, val); if (q === 1) run = null;
    }
    if (!document.hidden) document.querySelectorAll('canvas.xp').forEach(c => draw(c, still ? 1.3 : now / 1000 % 3600, dt));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    get value() { return val; }, get busy() { return !!run; },
    set(v) { if (!run) val = v; },
    stop(v) { run = null; val = v; },
    preview(r) { preview = r; },
    /* remplit la barre de « from » à « to » ; level(nouveau, ancien) à chaque niveau franchi */
    play(from, to, { level, step }) {
      if (still) { val = to; if (levelOf(to) > levelOf(from)) level(levelOf(to), levelOf(from)); step(1, to); return; }
      val = from; run = { from, to, t0: performance.now() + 500, ms: 1500 + Math.min(2200, 900 * (levelOf(to) - levelOf(from)) + (to - from) * 1.5), level, step };
    }
  };
})();
