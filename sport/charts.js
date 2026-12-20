/* Courbes et barres en SVG, une seule série par graphique. Doigt, souris ou flèches du clavier pour lire une valeur. */
'use strict';
const Chart = (() => {
  const book = {}; let seq = 0;
  const short = d => day(d).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
  /* 3 repères ronds qui encadrent les valeurs */
  function scale(lo, hi, zero) {
    if (zero) lo = 0; if (hi - lo < 1e-6) { hi += 1; if (!zero) lo -= 1; }
    const raw = (hi - lo) / 2, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw * 0.999), a = Math.floor(lo / step + 1e-9) * step, ticks = [];
    for (let v = a; ticks.length < 2 || ticks[ticks.length - 1] < hi - 1e-9; v += step) ticks.push(+v.toFixed(6));
    return ticks;
  }
  /* pts : [{ d, v, now }] ; fmt(v) : texte complet ; tick(v) : texte de l'axe ; bars : barres au lieu d'une ligne */
  function make(pts, { w, fmt, tick = fmt, label, bars = false, note }) {
    const id = 'ch' + (++seq), H = 148, top = 14, bot = 24, left = 2, ticks = scale(Math.min(...pts.map(p => p.v)), Math.max(...pts.map(p => p.v)), bars), lo = ticks[0], hi = ticks[ticks.length - 1];
    const axis = Math.max(...ticks.map(v => tick(v).length)) * 7 + 10, right = w - axis, t0 = +day(pts[0].d), t1 = +day(pts[pts.length - 1].d) || 1, n = pts.length, slot = (right - left) / n, bw = Math.max(2, Math.min(24, slot - 2));
    const y = v => top + (H - top - bot) * (1 - (v - lo) / (hi - lo)), x = (p, i) => bars ? left + slot * (i + 0.5) : t1 === t0 ? (left + right) / 2 : left + 5 + (right - left - 10) * (+day(p.d) - t0) / (t1 - t0);
    const P = pts.map((p, i) => ({ x: x(p, i), y: y(p.v), p })), base = y(Math.max(lo, 0)), f = v => v.toFixed(1), L = P[n - 1];
    let s = ticks.map(v => `<line class="gl" x1="${left}" x2="${right}" y1="${f(y(v))}" y2="${f(y(v))}"/><text class="ax" x="${w}" y="${f(y(v) + 4)}" text-anchor="end">${esc(tick(v))}</text>`).join('');
    s += `<text class="ax" x="${left}" y="${H - 4}">${short(pts[0].d)}</text>${n > 1 ? `<text class="ax" x="${right}" y="${H - 4}" text-anchor="end">${short(pts[n - 1].d)}</text>` : ''}`;
    if (bars) s += P.map(q => { const h = base - q.y; if (h < 0.5) return ''; const r = Math.min(4, bw / 2, h), a = q.x - bw / 2, b = q.x + bw / 2; return `<path class="${q.p.now ? 'cbar now' : 'cbar'}" d="M${f(a)} ${f(base)}V${f(q.y + r)}Q${f(a)} ${f(q.y)} ${f(a + r)} ${f(q.y)}H${f(b - r)}Q${f(b)} ${f(q.y)} ${f(b)} ${f(q.y + r)}V${f(base)}Z"/>`; }).join('');
    else { const d = P.map((q, i) => `${i ? 'L' : 'M'}${f(q.x)} ${f(q.y)}`).join(''); s += `<path class="area" d="${d}L${f(L.x)} ${H - bot}L${f(P[0].x)} ${H - bot}Z"/><path class="ln" d="${d}"/>${n < 13 ? P.slice(0, -1).map(q => `<circle class="pt" cx="${f(q.x)}" cy="${f(q.y)}" r="3"/>`).join('') : ''}<circle class="pt end" cx="${f(L.x)}" cy="${f(L.y)}" r="5"/>`; }
    book[id] = { P, w, H, fmt, bars, bw };
    return `<figure class="chart" id="${id}" tabindex="0" role="group" aria-label="${esc(label)}. ${esc(fmt(pts[0].v))}, ${esc(fmt(pts[n - 1].v))}."><svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true">${s}<line class="cross" y1="${top - 8}" y2="${H - bot}" hidden/><circle class="pt hover" r="5" hidden/></svg><output class="tip" hidden></output></figure>${note ? `<p class="dim small">${note}</p>` : ''}`;
  }
  function show(fig, i) {
    const b = book[fig.id], q = b && b.P[i]; if (!q) return; b.i = i;
    const line = fig.querySelector('.cross'), dot = fig.querySelector('.hover'), tip = fig.querySelector('.tip');
    line.setAttribute('x1', q.x); line.setAttribute('x2', q.x); line.removeAttribute('hidden'); if (!b.bars) { dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y); dot.removeAttribute('hidden'); }
    tip.innerHTML = `<b>${esc(b.fmt(q.p.v))}</b><span>${b.bars ? t('semaine du ', 'week of ') : ''}${short(q.p.d)}</span>`; tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(b.w - tip.offsetWidth, q.x - tip.offsetWidth / 2)) + 'px';
  }
  function hide(fig) { fig.querySelectorAll('.cross, .hover').forEach(e => e.setAttribute('hidden', '')); fig.querySelector('.tip').hidden = true; if (book[fig.id]) book[fig.id].i = undefined; }
  const near = (fig, cx) => { const b = book[fig.id], x = cx - fig.getBoundingClientRect().left; let k = 0; b.P.forEach((q, i) => { if (Math.abs(q.x - x) < Math.abs(b.P[k].x - x)) k = i; }); return k; };
  const at = e => e.target.closest && e.target.closest('.chart');
  ['pointermove', 'pointerdown'].forEach(n => document.addEventListener(n, e => { const f = at(e); document.querySelectorAll('.chart').forEach(c => { if (c !== f && c !== document.activeElement) hide(c); }); if (f && book[f.id]) show(f, near(f, e.clientX)); }));
  document.addEventListener('keydown', e => { const f = at(e); if (!f || !book[f.id] || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const b = book[f.id], n = b.P.length; show(f, Math.max(0, Math.min(n - 1, (b.i ?? n - 1) + (e.key === 'ArrowLeft' ? -1 : 1)))); });
  document.addEventListener('focusin', e => { const f = at(e); if (f && book[f.id] && f.matches(':focus-visible')) show(f, book[f.id].P.length - 1); });
  document.addEventListener('focusout', e => { const f = at(e); if (f) hide(f); });
  return { make, short, reset() { Object.keys(book).forEach(k => delete book[k]); } };
})();
