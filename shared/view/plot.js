/* Shared view: plot primitives (axes, ticks, paths) in SVG. */

import { svg } from './dom.js';

/* ================= Plot primitives ================= */

function makePlot(container, opts) {
  const W = opts.width || 320, H = opts.height || 200, m = opts.margin || { l: 46, r: 10, t: 22, b: 36 };
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img', 'aria-label': opts.title || '' });
  container.appendChild(s);
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const [x0, x1] = opts.x, [y0, y1] = opts.y;
  const sx = (x) => m.l + (x - x0) / (x1 - x0) * iw;
  const sy = (y) => m.t + ih - (y - y0) / (y1 - y0) * ih;
  svg('rect', { x: m.l, y: m.t, width: iw, height: ih, class: 'plot-bg' }, s);
  if (opts.title) svg('text', { x: m.l, y: 14, class: 'plot-title' }, s).textContent = opts.title;
  const gx = svg('g', { class: 'axis' }, s);
  (opts.xTicks || []).forEach(t => {
    const X = sx(t.v); if (X < m.l - 0.5 || X > m.l + iw + 0.5) return;
    svg('line', { x1: X, x2: X, y1: m.t, y2: m.t + ih, class: 'grid' }, gx);
    svg('text', { x: X, y: m.t + ih + 14, 'text-anchor': 'middle' }, gx).textContent = t.label;
  });
  (opts.yTicks || []).forEach(t => {
    const Y = sy(t.v); if (Y < m.t - 0.5 || Y > m.t + ih + 0.5) return;
    svg('line', { x1: m.l, x2: m.l + iw, y1: Y, y2: Y, class: 'grid' }, gx);
    svg('text', { x: m.l - 5, y: Y + 3.5, 'text-anchor': 'end' }, gx).textContent = t.label;
  });
  if (opts.xLabel) svg('text', { x: m.l + iw / 2, y: H - 6, 'text-anchor': 'middle', class: 'axis-label' }, s).textContent = opts.xLabel;
  if (opts.yLabel) svg('text', { x: 12, y: m.t + ih / 2, 'text-anchor': 'middle', class: 'axis-label', transform: `rotate(-90 12 ${m.t + ih / 2})` }, s).textContent = opts.yLabel;
  svg('rect', { x: m.l, y: m.t, width: iw, height: ih, class: 'plot-frame' }, s);
  const clipId = 'c' + Math.random().toString(36).slice(2);
  const defs = svg('defs', {}, s); const cp = svg('clipPath', { id: clipId }, defs);
  svg('rect', { x: m.l, y: m.t, width: iw, height: ih }, cp);
  const g = svg('g', { 'clip-path': `url(#${clipId})` }, s);
  const ix = (X) => x0 + (X - m.l) / iw * (x1 - x0);
  const iy = (Y) => y0 + (m.t + ih - Y) / ih * (y1 - y0);
  return { svg: s, g: g, sx: sx, sy: sy, ix: ix, iy: iy, m: m, iw: iw, ih: ih };
}

function niceTicks(lo, hi, n) {
  const span = hi - lo; if (!(span > 0)) return [lo];
  const step0 = span / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(f => f * mag).find(s => s >= step0) || 10 * mag;
  const out = []; for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(+t.toFixed(10));
  return out;
}
function logRadiusTicks(lo, hi) {
  const cand = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
  const r = cand.filter(c => Math.log(c) >= lo && Math.log(c) <= hi).map(c => ({ v: Math.log(c), label: c >= 1000 ? (c / 1000) + 'k' : String(c) }));
  if (r.length < 2) { const a = Math.exp(lo), b = Math.exp(hi); return niceTicks(a, b, 4).filter(t => t > 0).map(t => ({ v: Math.log(t), label: String(Math.round(t)) })); }
  return r;
}
function pathD(xs, ys) { let d = ''; for (let i = 0; i < xs.length; i++) d += (i ? 'L' : 'M') + xs[i].toFixed(2) + ' ' + ys[i].toFixed(2); return d; }

export { makePlot, niceTicks, logRadiusTicks, pathD };
