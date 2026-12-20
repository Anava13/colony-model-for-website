/* Lesson view: the lesson's figures, drawn as SVG in the site's style.

   drawCellTree     the family tree of one founder (step 1)
   drawTrajectory   a small graph of division chance against round
   drawRadiusCurve  colony radius against cell number, with the detection
                    threshold and the size range below it (step 2)
   drawFounderBar   what became of every founder on a plate (step 3)
   drawHistogram    colonies counted by radius on a log axis, optionally
                    colored by pool or class, hidden until the reader answers

   These functions only draw what they are given. They never run the model
   and never decide what the reader sees next. */

import { svg } from '../../shared/view/dom.js';

const BASELINE = 'rgb(77,115,191)', BRANCH = 'rgb(191,140,26)', INK = '#1b2638', GRAY = '#8b97ad';
const ROLE_COLOR = { shared: INK, baseline: BASELINE, branch: BRANCH };

function text(parent, x, y, s, attrs) {
  const t = svg('text', Object.assign({ x: x, y: y }, attrs || {}), parent);
  t.textContent = s;
  return t;
}

/* ---------------- Cell tree ---------------- */

function drawCellTree(container, tree) {
  // tree.rows[r] lists the cells present after round r: { x0, x1, dividing }.
  // Each cell sits at the middle of the span it inherited from its parent.
  const W = 640, rowH = 54, top = 20, H = top + rowH * (tree.rows.length - 1) + 26, left = 74, right = 14;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': tree.summary });
  container.appendChild(s);
  const X = (u) => left + u * (W - left - right), Y = (r) => top + r * rowH;
  tree.rows.forEach((row, r) => {
    text(s, 4, Y(r) + 4, r === 0 ? 'Founder' : 'Round ' + r, { class: 'round-label' });
    row.forEach(c => {
      if (c.parent) svg('line', { x1: X(c.parent.mid), y1: Y(r - 1) + 7, x2: X(c.mid), y2: Y(r) - 7, class: 'edge' }, s);
    });
  });
  tree.rows.forEach((row, r) => row.forEach(c => {
    svg('circle', { cx: X(c.mid), cy: Y(r), r: 6.5, class: c.dividing ? 'cell-div' : 'cell-stop' }, s);
  }));
  return s;
}

/* ---------------- Trajectory ---------------- */

function drawTrajectory(container, traj) {
  // Division chance against round for each pool, the variation as a gray
  // band of two standard deviations, and a dotted move for each branch.
  const W = 170, H = 130, m = { l: 28, r: 6, t: 8, b: 28 };
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': 'Division chance in each round' });
  container.appendChild(s);
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const sx = (r) => m.l + r / (traj.v + 1) * iw, sy = (p) => m.t + ih - p * ih;
  svg('path', { d: `M${m.l} ${m.t}V${m.t + ih}H${m.l + iw}`, class: 'axis' }, s);
  [0, 0.5, 1].forEach(p => text(s, m.l - 4, sy(p) + 3.5, p === 0.5 ? '0.5' : String(p), { class: 'tick', 'text-anchor': 'end' }));
  [0, 20, 40].forEach(r => text(s, sx(r), m.t + ih + 12, String(r), { class: 'tick', 'text-anchor': 'middle' }));
  text(s, m.l + iw / 2, H - 2, 'Round', { class: 'axis-title', 'text-anchor': 'middle' });
  traj.pools.forEach(p => {
    const rs = []; for (let r = p.start; r <= traj.v; r++) rs.push(r);
    const up = rs.map(r => sy(Math.min(1, p.phi[r - 1] + 2 * p.eps[r - 1]))), lo = rs.map(r => sy(Math.max(0, p.phi[r - 1] - 2 * p.eps[r - 1])));
    if (up.some((u, k) => Math.abs(u - lo[k]) > 0.3)) {
      let d = rs.map((r, k) => (k ? 'L' : 'M') + sx(r).toFixed(1) + ' ' + up[k].toFixed(1)).join('');
      d += rs.slice().reverse().map((r, k) => 'L' + sx(r).toFixed(1) + ' ' + lo[lo.length - 1 - k].toFixed(1)).join('') + 'Z';
      svg('path', { d: d, class: 'band' }, s);
    }
  });
  traj.pools.forEach(p => {
    let d = ''; for (let r = p.start; r <= traj.v; r++) d += (r === p.start ? 'M' : 'L') + sx(r).toFixed(1) + ' ' + sy(p.phi[r - 1]).toFixed(1);
    svg('path', { d: d, fill: 'none', stroke: ROLE_COLOR[p.role], 'stroke-width': 1.8 }, s);
  });
  traj.moves.forEach(mv => svg('path', { d: `M${sx(mv.round)} ${sy(mv.from)}V${sy(mv.to)}`, class: 'move' }, s));
  return s;
}

/* ---------------- Radius against cell number ---------------- */

function drawRadiusCurve(container, o) {
  // o: { radiusOf(n), threshold (um), marks: [{ cells, label }], highlight (cells) }
  // Both axes are logarithmic, so the cube-root relationship is a straight
  // line rising one step in radius for every three steps in cell number.
  const W = 640, H = 300, m = { l: 58, r: 34, t: 14, b: 44 };
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': 'Colony radius against the number of cells in the colony' });
  container.appendChild(s);
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const nLo = 0, nHi = 9, rLo = Math.log10(2), rHi = Math.log10(3000);
  const sx = (n) => m.l + (Math.log10(n) - nLo) / (nHi - nLo) * iw;
  const sy = (r) => m.t + ih - (Math.log10(r) - rLo) / (rHi - rLo) * ih;
  // The range below the threshold: colonies a photo can't resolve.
  const ty = sy(o.threshold);
  svg('rect', { x: m.l, y: ty, width: iw, height: m.t + ih - ty, fill: '#f3f5f9' }, s);
  text(s, m.l + iw - 6, m.t + ih - 8, 'Below the detection threshold: not counted', { class: 'tick', 'text-anchor': 'end' });
  svg('line', { x1: m.l, x2: m.l + iw, y1: ty, y2: ty, class: 'ref' }, s);
  text(s, m.l + iw - 4, ty - 5, `Detection threshold, ${o.threshold} µm (assumed)`, { class: 'ref-label', 'text-anchor': 'end' });
  svg('path', { d: `M${m.l} ${m.t}V${m.t + ih}H${m.l + iw}`, class: 'axis' }, s);
  [1, 1e3, 1e6, 1e9].forEach(n => text(s, sx(n), m.t + ih + 15, n === 1 ? '1' : n === 1e3 ? '1,000' : n === 1e6 ? '1 million' : '1 billion', { class: 'tick', 'text-anchor': 'middle' }));
  [2, 10, 50, 100, 1000].forEach(r => text(s, m.l - 6, sy(r) + 3.5, r.toLocaleString('en-US'), { class: 'tick', 'text-anchor': 'end' }));
  text(s, m.l + iw / 2, H - 6, 'Cells in the colony (log scale)', { class: 'axis-title', 'text-anchor': 'middle' });
  text(s, 13, m.t + ih / 2, 'Colony radius (µm, log scale)', { class: 'axis-title', 'text-anchor': 'middle', transform: `rotate(-90 13 ${m.t + ih / 2})` });
  let d = ''; for (let k = 0; k <= 90; k++) { const n = Math.pow(10, k / 10); d += (k ? 'L' : 'M') + sx(n).toFixed(1) + ' ' + sy(o.radiusOf(n)).toFixed(1); }
  svg('path', { d: d, fill: 'none', stroke: INK, 'stroke-width': 2 }, s);
  o.marks.forEach(mk => {
    const x = sx(mk.cells), y = sy(o.radiusOf(mk.cells));
    svg('circle', { cx: x, cy: y, r: mk.current ? 6.5 : 4.5, fill: mk.current ? BRANCH : BASELINE }, s);
    text(s, mk.anchor === 'end' ? x - 8 : x + 12, y + (mk.below ? 16 : -10), mk.label, { class: 'tick', 'text-anchor': mk.anchor || 'start' });
  });
  return s;
}

/* ---------------- Founder outcomes ---------------- */

function drawFounderBar(container, o) {
  // o: { total, counted, stopped, small } — one bar split by what became
  // of each founder: counted, every lineage stopped, or still too small.
  const W = 640, H = 74, l = 4, r = 4, barY = 8, barH = 26;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': `${o.counted} of ${o.total} founders counted` });
  container.appendChild(s);
  const iw = W - l - r, x = (v) => l + v / o.total * iw;
  const parts = [
    { v: o.counted, fill: BASELINE, label: `${o.counted.toLocaleString('en-US')} counted` },
    { v: o.stopped, fill: '#c9cfd9', label: `${o.stopped.toLocaleString('en-US')} stopped before reaching the threshold` },
    { v: o.small, fill: '#e6e9ef', label: `${o.small.toLocaleString('en-US')} still dividing, too small` }
  ];
  let at = 0;
  parts.forEach((p, i) => {
    if (p.v <= 0) return;
    svg('rect', { x: x(at), y: barY, width: Math.max(1, x(at + p.v) - x(at)), height: barH, fill: p.fill }, s);
    text(s, i === 0 ? x(at) : x(at + p.v), barY + barH + 18, p.label, { class: 'tick', 'text-anchor': i === 0 ? 'start' : 'end' });
    at += p.v;
  });
  return s;
}

/* ---------------- Histogram ---------------- */

const RADIUS_TICKS = [20, 30, 50, 70, 100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 10000, 15000, 20000];

function fixedEdges(lo, hi, nBins) {
  // Equal-width bins of log radius between lo and hi um, so a step's
  // histograms keep one axis while its sliders move.
  const a = Math.log(lo), b = Math.log(hi), e = [];
  for (let i = 0; i <= nBins; i++) e.push(a + (b - a) * i / nBins);
  return e;
}

function logEdges(radiusSets, nBins) {
  // Equal-width bins of log radius covering every plate on the step, so
  // plates on one step share an axis and can be compared by eye.
  let lo = Infinity, hi = -Infinity;
  radiusSets.forEach(rs => rs.forEach(r => { const x = Math.log(r); if (x < lo) lo = x; if (x > hi) hi = x; }));
  lo -= 0.08; hi += 0.08;
  const e = []; for (let i = 0; i <= nBins; i++) e.push(lo + (hi - lo) * i / nBins);
  return e;
}

function drawHistogram(container, o) {
  // o: { bins, edges, hidden, colored, color, peaks, reference, label, overlay, yMax }
  // overlay: bins of a second plate, drawn as an outline over the bars.
  // bins[i] = { count, parts[] } from the API's binComposition.
  const W = 470, H = 180, m = { l: 38, r: 8, t: 10, b: 36 };
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': o.label || 'Colonies by radius' });
  container.appendChild(s);
  const iw = W - m.l - m.r, ih = H - m.t - m.b, lo = o.edges[0], hi = o.edges[o.edges.length - 1];
  // o.yMax fixes the vertical axis, so it holds still while the reader
  // changes the plate; otherwise the axis fits the tallest bar.
  const yMax = o.yMax || Math.max(1, ...o.bins.map(b => b.count), ...(o.overlay || []).map(b => b.count)) * 1.12;
  const sx = (x) => m.l + (x - lo) / (hi - lo) * iw, sy = (y) => m.t + ih - y / yMax * ih;
  svg('path', { d: `M${m.l} ${m.t}V${m.t + ih}H${m.l + iw}`, class: 'axis' }, s);
  let lastX = -Infinity;
  RADIUS_TICKS.forEach(t => {
    const x = Math.log(t); if (x < lo || x > hi || sx(x) - lastX < 42 || sx(x) > m.l + iw - 18) return;
    lastX = sx(x);
    svg('path', { d: `M${sx(x)} ${m.t + ih}v4`, class: 'axis' }, s);
    text(s, sx(x), m.t + ih + 15, t.toLocaleString('en-US'), { class: 'tick', 'text-anchor': 'middle' });
  });
  text(s, m.l + iw / 2, H - 4, 'Colony radius (µm), log scale', { class: 'axis-title', 'text-anchor': 'middle' });
  const yStep = niceStep(yMax / 3);
  for (let y = 0; y <= yMax; y += yStep) text(s, m.l - 5, sy(y) + 3.5, String(y), { class: 'tick', 'text-anchor': 'end' });
  text(s, 11, m.t + ih / 2, 'Colonies', { class: 'axis-title', 'text-anchor': 'middle', transform: `rotate(-90 11 ${m.t + ih / 2})` });
  if (o.hidden) {
    text(s, m.l + iw / 2, m.t + ih / 2 - 4, 'Which colony sizes will this plate show?', { class: 'hidden-note', 'text-anchor': 'middle' });
    text(s, m.l + iw / 2, m.t + ih / 2 + 14, 'Answer to see.', { class: 'hidden-sub', 'text-anchor': 'middle' });
    return s;
  }
  const colors = o.colored ? [BASELINE, BRANCH] : [o.color || GRAY];
  o.bins.forEach((b, i) => {
    if (!b.count) return;
    const x0 = sx(o.edges[i]) + 0.4, w = Math.max(0.6, sx(o.edges[i + 1]) - sx(o.edges[i]) - 0.8);
    if (!o.colored) { svg('rect', { x: x0, y: sy(b.count), width: w, height: sy(0) - sy(b.count), fill: colors[0] }, s); return; }
    let base = 0;
    b.parts.forEach((h, p) => {
      if (h <= 0.001) return;
      svg('rect', { x: x0, y: sy(base + h), width: w, height: sy(base) - sy(base + h), fill: colors[p % colors.length] }, s);
      base += h;
    });
  });
  if (o.overlay) {
    let d = '';
    o.overlay.forEach((b, i) => { const y = sy(b.count).toFixed(1); d += (i ? 'L' : 'M') + sx(o.edges[i]).toFixed(1) + ' ' + y + 'L' + sx(o.edges[i + 1]).toFixed(1) + ' ' + y; });
    svg('path', { d: d, fill: 'none', stroke: INK, 'stroke-width': 2 }, s);
  }
  if (o.reference) {
    const X = sx(Math.log(o.reference));
    svg('line', { x1: X, x2: X, y1: m.t, y2: m.t + ih, class: 'ref' }, s);
    text(s, X + 4, m.t + 10, o.reference.toLocaleString('en-US') + ' µm', { class: 'ref-label' });
  }
  (o.peaks || []).forEach(p => { if (p > 0) { const X = sx(Math.log(p)); svg('line', { x1: X, x2: X, y1: m.t, y2: m.t + ih, class: 'peak' }, s); } });
  return s;
}

function niceStep(raw) {
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  return [1, 2, 2.5, 5, 10].map(f => f * mag).find(st => st >= raw) || 10 * mag;
}

export { drawCellTree, drawTrajectory, drawRadiusCurve, drawFounderBar, drawHistogram, logEdges, fixedEdges };
