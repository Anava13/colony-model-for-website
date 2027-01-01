/* Lesson view: the lesson's figures, drawn as SVG in the site's style.

   drawLineageMap   one colony over 40 rounds: every cell for the first
                    rounds, then one band per lineage (step 1)
   drawThicknessKey what a band's thickness means on the lineage map
   drawColonyGrowth total cells against round for colonies grown at one phi
   drawTrajectory   a small graph of division chance against round
   drawRadiusCurve  colony radius against cell number, with the detection
                    threshold and the size range below it (step 2)
   drawFounderBar   what became of every founder on a plate (step 3)
   drawHistogram    colonies counted by radius on a log axis, optionally
                    colored by pool or class, hidden until the reader answers

   These functions only draw what they are given. They never run the model
   and never decide what the reader sees next. */

import { svg, onPhone } from '../../shared/view/dom.js';

const BASELINE = 'rgb(77,115,191)', BRANCH = 'rgb(191,140,26)', INK = '#1b2638', GRAY = '#8b97ad';
const ROLE_COLOR = { shared: INK, baseline: BASELINE, branch: BRANCH };

function text(parent, x, y, s, attrs) {
  const t = svg('text', Object.assign({ x: x, y: y }, attrs || {}), parent);
  t.textContent = s;
  return t;
}

/* ---------------- One colony: lineage map and growth ---------------- */

const LOG_MAX_LINEAGE = 10;                              // a lineage of 10 billion cells fills its slot
const mapSize = () => onPhone() ? { W: 310, H: 390, t: 36, b: 42 } : { W: 700, H: 440, t: 36, b: 32 };   // shared with its key
const bandWidth = (cells, slot) => Math.max(1.6, slot * 0.9 * Math.min(1, Math.log10(Math.max(1, cells)) / LOG_MAX_LINEAGE));

function drawLineageMap(container, colony, o) {
  // Rounds run left to right. The first o.treeRounds rounds show every
  // cell, each placed at the middle of the span it inherited. After that,
  // each lineage still dividing is one band whose thickness shows its cell
  // count on a log scale. A band is blue while any of its cells divide and
  // gray once all have stopped; stopped cells stay in the colony.
  // o: { treeRounds, rounds, label }
  const phone = onPhone(), { W, H, t, b } = mapSize(), m = { l: 14, r: 14, t, b };
  const iw = W - m.l - m.r, ih = H - m.t - m.b, wTree = (phone ? 0.36 : 0.3) * iw;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': o.label });
  container.appendChild(s);
  const T = o.treeRounds, R = o.rounds;
  const X = (r) => r <= T ? m.l + r / T * wTree : m.l + wTree + (r - T) / (R - T) * (iw - wTree);
  const Y = (u) => m.t + u * ih;
  const slot = ih / Math.pow(2, T), thick = (cells) => bandWidth(cells, slot);

  // Region captions and the divider between them.
  text(s, m.l + wTree / 2, 14, phone ? 'Every cell' : `Rounds 1 to ${T}: every cell`, { class: 'axis-title', 'text-anchor': 'middle' });
  text(s, X(T) + (iw - wTree) / 2, 14, phone ? 'Each lineage as one band' : `Rounds ${T + 1} to ${R}: each lineage as one band`, { class: 'axis-title', 'text-anchor': 'middle' });
  svg('path', { d: `M${X(T)} ${m.t - 14}V${m.t + ih + 4}`, stroke: '#d5dae3', 'stroke-dasharray': '3 3' }, s);

  // Bands, drawn first so the cells sit on top of them.
  colony.lineages.forEach(l => {
    // One shape while the lineage divides (blue), one after (gray), so no
    // seams show between rounds.
    const y = Y(l.cell.mid), end = l.stopRound > 0 ? l.stopRound : R;
    const shape = (a, b, fill) => {
      if (b <= a) return;
      let top = '', bottom = '';
      for (let r = a; r <= b; r++) {
        const h = thick(l.cells[r]) / 2;
        top += (r === a ? 'M' : 'L') + X(r).toFixed(1) + ' ' + (y - h).toFixed(1);
        bottom = 'L' + X(r).toFixed(1) + ' ' + (y + h).toFixed(1) + bottom;
      }
      svg('path', { d: top + bottom + 'Z', fill: fill }, s);
    };
    shape(T, end, BASELINE);
    shape(end, R, '#b5bcc7');
  });

  // The cell-by-cell tree.
  const rows = colony.tree.rows, rad = Math.min(6.5, slot * 0.33);
  rows.forEach((row, r) => row.forEach(c => {
    if (c.parent) svg('line', { x1: X(r - 1), y1: Y(c.parent.mid), x2: X(r), y2: Y(c.mid), class: 'edge' }, s);
  }));
  rows.forEach((row, r) => row.forEach(c => svg('circle', { cx: X(r), cy: Y(c.mid), r: rad, class: c.dividing ? 'cell-div' : 'cell-stop' }, s)));

  // Round axis.
  const base = m.t + ih + 8;
  svg('path', { d: `M${m.l} ${base}H${m.l + iw}`, class: 'axis' }, s);
  const ticks = []; for (let r = 0; r <= T; r++) ticks.push(r); for (let r = 10; r <= R; r += 10) ticks.push(r);
  ticks.forEach(r => {
    svg('path', { d: `M${X(r)} ${base}v4`, class: 'axis' }, s);
    text(s, X(r), base + 15, String(r), { class: 'tick', 'text-anchor': r === 0 ? 'start' : r === R ? 'end' : 'middle' });
  });
  text(s, m.l + iw / 2, H - 2, 'Round', { class: 'axis-title', 'text-anchor': 'middle' });
  return s;
}

function drawThicknessKey(container, treeRounds) {
  // What band thickness means: three sample bands at fixed cell counts,
  // drawn at the lineage map's scale.
  const map = mapSize(), W = onPhone() ? 310 : 330, H = 26, slot = (map.H - map.t - map.b) / Math.pow(2, treeRounds);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf key', role: 'img', 'aria-label': 'Band thickness shows the cells in a lineage, on a log scale' });
  container.appendChild(s);
  [[1e3, '1,000 cells'], [1e6, '1 million'], [1e9, '1 billion']].forEach(([n, label], k) => {
    const t = bandWidth(n, slot), x = 4 + k * (W - 6) / 3;
    svg('rect', { x: x, y: 13 - t / 2, width: 26, height: t, fill: BASELINE }, s);
    text(s, x + 32, 17, label, { class: 'tick' });
  });
  return s;
}

function drawColonyGrowth(container, o) {
  // Total cells against round for the colonies grown at one phi: earlier
  // colonies in gray, the newest in blue, with the cell count at which a
  // colony reaches the detection threshold.
  // o: { current, previous[], rounds, thresholdCells, thresholdUm, label }
  const W = onPhone() ? 310 : 700, H = 210, m = { l: 66, r: 14, t: 12, b: 32 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b, yTop = 12;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': o.label });
  container.appendChild(s);
  const sx = (r) => m.l + r / o.rounds * iw, sy = (n) => m.t + ih - Math.log10(Math.max(1, n)) / yTop * ih;
  svg('path', { d: `M${m.l} ${m.t}V${m.t + ih}H${m.l + iw}`, class: 'axis' }, s);
  [[1, '1'], [1e3, '1,000'], [1e6, '1 million'], [1e9, '1 billion'], [1e12, '1 trillion']].forEach(([n, label]) =>
    text(s, m.l - 5, sy(n) + 3.5, label, { class: 'tick', 'text-anchor': 'end' }));
  for (let r = 0; r <= o.rounds; r += 10) text(s, sx(r), m.t + ih + 15, String(r), { class: 'tick', 'text-anchor': 'middle' });
  text(s, m.l + iw / 2, H - 2, 'Round', { class: 'axis-title', 'text-anchor': 'middle' });
  text(s, 11, m.t + ih / 2, 'Cells (log)', { class: 'axis-title', 'text-anchor': 'middle', transform: `rotate(-90 11 ${m.t + ih / 2})` });
  svg('path', { d: `M${m.l} ${sy(o.thresholdCells)}H${m.l + iw}`, class: 'ref' }, s);
  text(s, m.l + 6, sy(o.thresholdCells) - 5, `${o.thresholdUm} µm, about ${o.thresholdCellsLabel} cells: resolvable`, { class: 'ref-label' });
  const line = (c) => c.totals.map((n, r) => (r ? 'L' : 'M') + sx(r).toFixed(1) + ' ' + sy(n).toFixed(1)).join('');
  o.previous.forEach(c => svg('path', { d: line(c), fill: 'none', stroke: '#c9cfd9', 'stroke-width': 1.2 }, s));
  svg('path', { d: line(o.current), fill: 'none', stroke: BASELINE, 'stroke-width': 2.4 }, s);
  svg('circle', { cx: sx(o.rounds), cy: sy(o.current.final), r: 4, fill: BASELINE }, s);
  return s;
}

/* ---------------- Trajectory ---------------- */

function drawTrajectory(container, traj) {
  // Division chance against round for each pool, the variation as a gray
  // band of two standard deviations, and a dotted move for each branch.
  const W = onPhone() ? 250 : 170, H = 130, m = { l: 28, r: 6, t: 8, b: 28 };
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
  const phone = onPhone(), W = phone ? 310 : 640, H = phone ? 280 : 300, m = { l: phone ? 52 : 58, r: phone ? 26 : 34, t: 14, b: 44 };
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
  text(s, m.l + iw - 4, ty - 5, `${phone ? 'Threshold' : 'Detection threshold'}, ${o.threshold} µm (assumed)`, { class: 'ref-label', 'text-anchor': 'end' });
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
    // A label that would run off a phone's narrow chart ends at the chart's edge instead.
    const runsOff = phone && mk.anchor !== 'end' && x + 12 + mk.label.length * 5.8 > W;
    text(s, runsOff ? W - 4 : mk.anchor === 'end' ? x - 8 : x + 12, y + (mk.below ? 16 : -10), mk.label, { class: 'tick', 'text-anchor': runsOff ? 'end' : mk.anchor || 'start' });
  });
  return s;
}

/* ---------------- Founder outcomes ---------------- */

function drawFounderBar(container, o) {
  // One bar split by what became of each founder, in the order of
  // o.parts: [{ v, fill }]. The labels go in a legend under the bar, so a
  // thin segment never pushes its label onto its neighbor's. A segment with
  // any founders is drawn at least 4 units wide so it stays visible.
  const W = 640, H = 30;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': o.label });
  container.appendChild(s);
  const shown = o.parts.filter(p => p.v > 0), widths = shown.map(p => Math.max(4, p.v / o.total * W));
  const scale = W / widths.reduce((a, w) => a + w, 0);
  let at = 0;
  shown.forEach((p, k) => {
    const w = widths[k] * scale;
    svg('rect', { x: at, y: 2, width: w, height: 26, fill: p.fill }, s);
    at += w;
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
  // o: { bins, edges, hidden, colored, color, peaks, reference, label, overlay, yMax, above, below }
  // above, below: colonies outside the radius axis, reported as text markers.
  // overlay: bins of a second plate, drawn as an outline over the bars.
  // bins[i] = { count, parts[] } from the API's binComposition.
  const phone = onPhone(), W = phone ? 310 : 470, H = 192, m = { l: 38, r: 8, t: 22, b: 36 };
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lf', role: 'img', 'aria-label': o.label || 'Colonies by radius' });
  container.appendChild(s);
  const iw = W - m.l - m.r, ih = H - m.t - m.b, lo = o.edges[0], hi = o.edges[o.edges.length - 1];
  // o.yMax fixes the vertical axis, so bar heights compare across plates;
  // otherwise the axis fits the tallest bar. A bar taller than a fixed axis
  // is cut at the top, marked with a break, and labeled with its count (see
  // markOverflow below). sy() clamps at the top so nothing draws past it.
  const yMax = o.yMax || Math.max(1, ...o.bins.map(b => b.count), ...(o.overlay || []).map(b => b.count)) * 1.12;
  const sx = (x) => m.l + (x - lo) / (hi - lo) * iw, sy = (y) => m.t + ih - Math.min(y, yMax) / yMax * ih;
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
  for (let y = 0; y <= yMax; y += yStep) text(s, m.l - 5, sy(y) + 3.5, y.toLocaleString('en-US'), { class: 'tick', 'text-anchor': 'end' });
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
  markOverflow(s, o.bins, o.edges, yMax, sx, m.t);
  // Colonies off the radius axis: an arrow and a count at that end.
  if (o.above) text(s, m.l + iw - 2, m.t + 12, `${o.above.toLocaleString('en-US')} ${o.above === 1 ? 'colony' : 'colonies'} larger than ${Math.round(Math.exp(hi)).toLocaleString('en-US')} µm →`, { class: 'offaxis-label', 'text-anchor': 'end' });
  if (o.below) text(s, m.l + 4, m.t + (phone && o.above ? 26 : 12), `← ${o.below.toLocaleString('en-US')} smaller than ${Math.round(Math.exp(lo)).toLocaleString('en-US')} µm`, { class: 'offaxis-label' });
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

function markOverflow(s, bins, edges, yMax, sx, top) {
  // Bars over yMax: a white break across each bar near the top, and the
  // true counts printed above. Neighboring tall bars share one label, read
  // left to right ("816 / 412"), so labels never overlap.
  const runs = [];
  bins.forEach((b, i) => {
    if (b.count <= yMax) return;
    const last = runs[runs.length - 1];
    if (last && last.end === i - 1) { last.end = i; last.counts.push(b.count); }
    else runs.push({ start: i, end: i, counts: [b.count] });
  });
  runs.forEach(r => {
    for (let i = r.start; i <= r.end; i++) {
      const x0 = sx(edges[i]), x1 = sx(edges[i + 1]);
      svg('path', { d: `M${x0 - 1} ${top + 9}L${x1 + 1} ${top + 5}V${top + 8}L${x0 - 1} ${top + 12}Z`, fill: '#fff' }, s);
    }
    const mid = (sx(edges[r.start]) + sx(edges[r.end + 1])) / 2;
    text(s, mid, top - 6, r.counts.map(c => c.toLocaleString('en-US')).join(' / '), { class: 'overflow-label', 'text-anchor': 'middle' });
  });
}

function niceStep(raw) {
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  return [1, 2, 2.5, 5, 10].map(f => f * mag).find(st => st >= raw) || 10 * mag;
}

export { drawLineageMap, drawThicknessKey, drawColonyGrowth, drawTrajectory, drawRadiusCurve, drawFounderBar, drawHistogram, logEdges, fixedEdges };
