/* Explorer results view: the overview map, summary table, and the plots
   of each selected colony set. */

import { logHistogram, logKDE } from '../../../engine/index.js';
import { fitter, eachSet, updateFitStatus } from '../../run/controller/fitter.js';
import { state } from '../../state/model/state.js';
import { drawTrajectory } from '../../trajectory/view/trajectory-view.js';
import { rgb, fmtNum } from '../../../shared/model/format.js';
import { $, el, svg } from '../../../shared/view/dom.js';
import { makePlot, niceTicks, logRadiusTicks, pathD } from '../../../shared/view/plot.js';
import { samplePlate } from '../../../shared/model/plate-photo.js';
import { drawDish } from '../../../shared/view/dish-view.js';

/* ================= Results ================= */

function setLabel(grid, o, n) {
  const a = grid.ordinal[o], b = grid.nominal[n];
  return [a, b].filter(Boolean).join(' / ');
}

function renderResults() {
  const host = $('#results-body'); host.innerHTML = '';
  const run = state.run; if (!run) return;
  $('#results-title').textContent = run.label;
  $('#results').hidden = false;
  const nSets = run.grid.ordinal.length * run.grid.nominal.length;
  const bar = el('div', { class: 'fit-bar' }, [
    el('span', { id: 'fit-status', 'aria-live': 'polite' }),
    el('button', { id: 'fit-all', class: 'small', type: 'button', text: 'Fit all sets', onclick: () => {
      const all = []; eachSet(run, (r, o, n) => all.push([o, n])); fitter.request(all, false); } }),
    el('button', { id: 'fit-stop', class: 'small', type: 'button', text: 'Stop fitting', hidden: 'hidden', onclick: () => fitter.stop() })]);
  host.appendChild(bar);
  if (nSets > 4) host.appendChild(renderOverview(run));
  host.appendChild(renderSummaryTable(run));
  const detail = el('div', { class: 'details' });
  const shared = $('#shared-axis').checked;
  const allR = [];
  state.selected.forEach(([o, n]) => allR.push(...run.results[o][n].radii));
  let edges = null;
  if (shared && allR.length > 1) {
    const lr = allR.map(Math.log), lo = Math.min(...lr) - 0.1, hi = Math.max(...lr) + 0.1;
    edges = []; for (let i = 0; i <= 50; i++) edges.push(lo + (hi - lo) * i / 50);
  }
  state.selected.forEach(([o, n]) => detail.appendChild(renderSetDetail(run, o, n, edges)));
  host.appendChild(detail);
  updateFitStatus();
}

function renderOverview(run) {
  const wrap = el('div', { class: 'overview' });
  const head = el('div', { class: 'overview-head' });
  const metric = el('select', { id: 'metric', 'aria-label': 'Overview metric' }, [
    el('option', { value: 'modes', text: 'Modes in the density curve' }), el('option', { value: 'k', text: 'Mixture components (BIC)' }),
    el('option', { value: 'median', text: 'Median radius (µm)' }), el('option', { value: 'cv', text: 'CV of radius' }),
    el('option', { value: 'n', text: 'Measurable colonies' })]);
  metric.value = state.metric || 'modes';
  metric.addEventListener('change', () => { state.metric = metric.value; renderResults(); });
  head.appendChild(el('label', { class: 'field' }, [el('span', { text: 'Map' }), metric]));
  head.appendChild(el('span', { class: 'hint', text: 'Select a cell to show that colony set below. Shift-select adds it beside the current one.' }));
  wrap.appendChild(head);
  const g = run.grid, nr = g.ordinal.length, nc = g.nominal.length;
  const cw = Math.max(26, Math.min(70, Math.floor(620 / nc))), ch = Math.max(16, Math.min(30, Math.floor(420 / nr)));
  const ml = 120, mt = 70, W = ml + cw * nc + 20, H = mt + ch * nr + 10;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'heatmap', role: 'img', 'aria-label': 'Overview map' });
  const m = state.metric || 'modes';
  const val = (r) => { const a = r.analysis; return m === 'modes' ? a.modes.n_modes : m === 'k' ? ((r.fit === 'done' && a.mixture ? a.mixture.k : NaN)) : m === 'median' ? a.median : m === 'cv' ? a.cv : a.n; };
  const vals = []; for (let o = 0; o < nr; o++) for (let n = 0; n < nc; n++) vals.push(val(run.results[o][n]));
  const fin = vals.filter(Number.isFinite), vmin = Math.min(...fin), vmax = Math.max(...fin);
  const color = (x) => {
    if (!Number.isFinite(x)) return '#eee';
    if (m === 'modes' || m === 'k') return x <= 0 ? '#e8e8e8' : x === 1 ? '#d9e3f0' : x === 2 ? '#cc4040' : '#8c1f1f';
    const t = vmax > vmin ? (x - vmin) / (vmax - vmin) : 0.5;
    const a = [235, 240, 248], b = [37, 70, 140];
    return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')})`;
  };
  for (let n = 0; n < nc; n++) {
    const t = svg('text', { x: ml + n * cw + cw / 2, y: mt - 6, 'text-anchor': 'start', class: 'hm-label', transform: `rotate(-45 ${ml + n * cw + cw / 2} ${mt - 6})` }, s);
    t.textContent = g.nominal[n];
  }
  for (let o = 0; o < nr; o++) {
    svg('text', { x: ml - 6, y: mt + o * ch + ch / 2 + 4, 'text-anchor': 'end', class: 'hm-label' }, s).textContent = g.ordinal[o] || '';
    for (let n = 0; n < nc; n++) {
      const x = val(run.results[o][n]);
      const sel = state.selected.some(([a, b]) => a === o && b === n);
      const r = svg('rect', { x: ml + n * cw + 1, y: mt + o * ch + 1, width: cw - 2, height: ch - 2, fill: color(x), class: sel ? 'hm-cell sel' : 'hm-cell', tabindex: 0 }, s);
      const fs = run.results[o][n].fit;
      const fitWord = { none: 'mixture not fitted', queued: 'mixture fit waiting', running: 'mixture fit running', done: 'mixture fitted', off: 'mixture fitting off' }[fs];
      const tt = svg('title', {}, r); tt.textContent = `${setLabel(g, o, n)}: ${m === 'k' && fs !== 'done' ? 'not fitted' : m === 'median' ? fmtNum(x, 0) : m === 'cv' ? fmtNum(x, 2) : x} (${fitWord})`;
      if ((m === 'modes' || m === 'k') && ch >= 14 && cw >= 18) {
        const tx = svg('text', { x: ml + n * cw + cw / 2, y: mt + o * ch + ch / 2 + 4, 'text-anchor': 'middle', class: x >= 2 ? 'hm-val light' : 'hm-val' }, s);
        tx.textContent = Number.isFinite(x) ? x : '';
      }
      const pick = (ev) => {
        if (ev.shiftKey) { if (!sel) state.selected = state.selected.concat([[o, n]]).slice(-4); }
        else state.selected = [[o, n]];
        fitter.request(state.selected, true);
        renderResults();
      };
      if (fs !== 'off' && ch >= 12 && cw >= 14) {
        const ic = svg('circle', { cx: ml + (n + 1) * cw - 5, cy: mt + o * ch + 5, r: 2.6, class: 'fit-icon ' + fs, 'data-o': o, 'data-n': n }, s);
        ic.style.pointerEvents = 'none';
      }
      r.addEventListener('click', pick);
      r.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(ev); } });
    }
  }
  wrap.appendChild(el('div', { class: 'heatmap-wrap' }, [s]));
  if (run.sweeps) wrap.appendChild(el('div', { class: 'legend fit-legend' }, [
    el('span', {}, [fitGlyph('none'), 'mixture not fitted']), el('span', {}, [fitGlyph('running'), 'fitting']), el('span', {}, [fitGlyph('done'), 'fitted and saved'])]));
  if (m === 'modes' || m === 'k') {
    wrap.appendChild(el('div', { class: 'legend' }, [
      el('span', {}, [el('i', { style: 'background:#d9e3f0' }), '1']), el('span', {}, [el('i', { style: 'background:#cc4040' }), '2']),
      el('span', {}, [el('i', { style: 'background:#8c1f1f' }), '3 or more']), el('span', {}, [el('i', { style: 'background:#e8e8e8' }), m === 'k' ? 'not fitted, or too few colonies' : 'too few colonies'])]));
  } else {
    wrap.appendChild(el('div', { class: 'legend' }, [el('span', { text: `light ${m === 'median' ? fmtNum(vmin, 0) : m === 'cv' ? fmtNum(vmin, 2) : vmin} to dark ${m === 'median' ? fmtNum(vmax, 0) : m === 'cv' ? fmtNum(vmax, 2) : vmax}` })]));
  }
  return wrap;
}

function fitGlyph(state_) {
  const g = svg('svg', { viewBox: '0 0 10 10', width: 11, height: 11, class: 'glyph' });
  svg('circle', { cx: 5, cy: 5, r: 3.2, class: 'fit-icon ' + state_ }, g);
  return g;
}

function mixtureNote(run, r) {
  return { off: 'mixture off', none: 'not fitted yet', queued: 'waiting to fit', running: 'fitting…', done: 'too few colonies' }[r.fit];
}

function renderSummaryTable(run) {
  const t = el('table', { class: 'summary' });
  t.appendChild(el('thead', {}, [el('tr', {}, ['Colony set', 'Measurable / simulated', 'Median (µm)', 'Mean (µm)', 'CV', 'Modes', 'Mixture', 'Components: median µm (weight, form)'].map(h => el('th', { text: h })))]));
  const tb = el('tbody');
  state.selected.forEach(([o, n]) => {
    const a = run.results[o][n].analysis;
    const res = run.results[o][n];
    const comps = res.fit === 'done' && a.mixture ? a.mixture.components.map(c => `${c.median_radius.toFixed(0)} (${c.weight.toFixed(2)}, ${c.form})`).join('; ') : mixtureNote(run, res);
    const alt = (a.alternatives || []).map(x => `${x.method} k = ${x.k}, AIC ${x.aic_radius.toFixed(0)}`).join('; ');
    const mix = res.fit === 'done' && a.mixture ? `${a.mixture.method}, k = ${a.mixture.k}, AIC ${a.mixture.aic_radius.toFixed(0)}` + (alt ? ` (beat ${alt})` : '') : '–';
    tb.appendChild(el('tr', {}, [setLabel(run.grid, o, n) || 'Colony set', `${a.n} / ${a.n_simulated}`, fmtNum(a.median, 0), fmtNum(a.mean, 0), fmtNum(a.cv, 2), String(a.modes.n_modes), mix, comps].map(x => el('td', { text: x }))));
  });
  t.appendChild(tb);
  return el('div', { class: 'table-wrap' }, [t]);
}

function renderSetDetail(run, o, n, edges) {
  const res = run.results[o][n], cell = run.grid.cells[o][n], a = res.analysis;
  const card = el('section', { class: 'set' });
  card.appendChild(el('h3', { text: setLabel(run.grid, o, n) || 'Colony set' }));
  const plots = el('div', { class: 'set-plots' });
  const box = (title) => { const d = el('div', { class: 'plot-box' }); plots.appendChild(d); return d; };
  drawTrajectory(box(), cell, { title: 'Trajectory', width: 340, height: 210, eventInfo: true });
  const r = res.radii;
  if (r.length < 2) {
    plots.appendChild(el('p', { class: 'hint', text: `Only ${r.length} colonies reached the detection limit.` }));
    card.appendChild(plots); return card;
  }
  const h = logHistogram(r, edges);
  const xLo = h.edges[0], xHi = h.edges[h.edges.length - 1];
  const xt = logRadiusTicks(xLo, xHi);
  const yMaxH = Math.max(...h.counts) * 1.1;
  // Histogram
  const ph = makePlot(box(), { width: 340, height: 210, x: [xLo, xHi], y: [0, yMaxH], title: `Histogram, n = ${r.length}`,
    xLabel: 'Colony radius (µm)', yLabel: 'Colonies', xTicks: xt, yTicks: niceTicks(0, yMaxH, 4).map(t => ({ v: t, label: String(t) })) });
  h.counts.forEach((c, i) => { if (c) svg('rect', { x: ph.sx(h.edges[i]) + 0.3, y: ph.sy(c), width: Math.max(0.5, ph.sx(h.edges[i + 1]) - ph.sx(h.edges[i]) - 0.6), height: ph.sy(0) - ph.sy(c), class: 'bar' }, ph.g); });
  // KDE on log radius
  const k = logKDE(r, xLo, xHi);
  const yMaxK = Math.max(...k.y) * 1.1;
  const pk = makePlot(box(), { width: 340, height: 210, x: [xLo, xHi], y: [0, yMaxK], title: `Kernel density, ${a.modes.n_modes} mode${a.modes.n_modes === 1 ? '' : 's'}`,
    xLabel: 'Colony radius (µm)', yLabel: 'Density (log radius)', xTicks: xt, yTicks: niceTicks(0, yMaxK, 4).map(t => ({ v: t, label: t.toFixed(2) })) });
  svg('path', { d: pathD(k.x.map(pk.sx), k.y.map(pk.sy)) + `L${pk.sx(xHi)} ${pk.sy(0)}L${pk.sx(xLo)} ${pk.sy(0)}Z`, class: 'kde-fill' }, pk.g);
  svg('path', { d: pathD(k.x.map(pk.sx), k.y.map(pk.sy)), class: 'kde-line' }, pk.g);
  (a.modes.peaks || []).forEach(p => { if (p.x > 0) svg('line', { x1: pk.sx(Math.log(p.x)), x2: pk.sx(Math.log(p.x)), y1: pk.sy(0), y2: pk.sy(yMaxK), class: 'mode-mark' }, pk.g); });
  // Mixture
  const mixTitle = a.mixture ? `${a.mixture.method} mixture, k = ${a.mixture.k}` : 'Mixture fit';
  const pm = makePlot(box(), { width: 340, height: 210, x: [xLo, xHi], y: [0, yMaxH], title: mixTitle,
    xLabel: 'Colony radius (µm)', yLabel: 'Colonies', xTicks: xt, yTicks: niceTicks(0, yMaxH, 4).map(t => ({ v: t, label: String(t) })) });
  h.counts.forEach((c, i) => { if (c) svg('rect', { x: pm.sx(h.edges[i]) + 0.3, y: pm.sy(c), width: Math.max(0.5, pm.sx(h.edges[i + 1]) - pm.sx(h.edges[i]) - 0.6), height: pm.sy(0) - pm.sy(c), class: 'bar faint' }, pm.g); });
  if (a.mixture) {
    const xs = []; for (let i = 0; i <= 300; i++) xs.push(xLo + (xHi - xLo) * i / 300);
    const total = new Array(xs.length).fill(0);
    const compColors = ['#4d73bf', '#bf8c1a', '#5f9e4c', '#bf4d73', '#734dbf'];
    const scaleN = r.length * h.width;
    a.mixture.components.forEach((c, j) => {
      // Expected colonies per log-radius bin. A component fitted on log
      // radius is normal there; a component fitted on radius carries the
      // Jacobian r when shown on the log axis.
      const ys = xs.map(x => {
        if (c.scale === 'log') return c.weight * Math.exp(-0.5 * Math.pow((x - c.mu) / c.sigma, 2)) / (c.sigma * Math.sqrt(2 * Math.PI)) * scaleN;
        const rr = Math.exp(x);
        return c.weight * Math.exp(-0.5 * Math.pow((rr - c.mu) / c.sigma, 2)) / (c.sigma * Math.sqrt(2 * Math.PI)) * rr * scaleN;
      });
      ys.forEach((y, i) => total[i] += y);
      svg('path', { d: pathD(xs.map(pm.sx), ys.map(pm.sy)), fill: 'none', stroke: compColors[j % 5], 'stroke-width': 1.6 }, pm.g);
    });
    svg('path', { d: pathD(xs.map(pm.sx), total.map(pm.sy)), fill: 'none', stroke: '#222', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, pm.g);
  } else {
    svg('text', { x: pm.m.l + 8, y: pm.m.t + 16, class: 'hint-svg' }, pm.svg).textContent =
      { off: 'Mixture fitting is off', none: 'Not fitted yet', queued: 'Waiting to fit…', running: 'Fitting the mixture…', done: 'Fewer than 10 colonies' }[res.fit];
  }
  // Composition
  if (cell.pools.length > 1) {
    const pc = makePlot(box(), { width: 340, height: 210, x: [xLo, xHi], y: [0, yMaxH], title: 'Lineage composition',
      xLabel: 'Colony radius (µm)', yLabel: 'Colonies', xTicks: xt, yTicks: niceTicks(0, yMaxH, 4).map(t => ({ v: t, label: String(t) })) });
    const lr = r.map(Math.log);
    for (let b = 0; b < h.counts.length; b++) {
      if (!h.counts[b]) continue;
      const fr = new Array(cell.pools.length).fill(0); let cnt = 0;
      lr.forEach((x, i) => {
        const inBin = x >= h.edges[b] && (x < h.edges[b + 1] || (b === h.counts.length - 1 && x <= h.edges[b + 1]));
        if (!inBin) return;
        const tot = res.pool_cells[i].reduce((s, y) => s + y, 0) || 1;
        res.pool_cells[i].forEach((y, p) => fr[p] += y / tot); cnt++;
      });
      let base = 0;
      fr.forEach((f, p) => {
        const hgt = h.counts[b] * f / cnt; if (hgt <= 0.01) return;
        svg('rect', { x: pc.sx(h.edges[b]) + 0.3, y: pc.sy(base + hgt), width: Math.max(0.5, pc.sx(h.edges[b + 1]) - pc.sx(h.edges[b]) - 0.6), height: pc.sy(base) - pc.sy(base + hgt), fill: rgb(cell.pools[p].color) }, pc.g);
        base += hgt;
      });
    }
  }
  card.appendChild(plots);
  card.appendChild(renderPhoto(run, o, n, res));
  return card;
}

function renderPhoto(run, o, n, res) {
  // The set's colonies as a photo of one dish might show them. The input is
  // the list of counted radii; each set gets its own repeatable layout from
  // the run's seed and the set's position in the grid.
  const founders = res.analysis.n_simulated || res.radii.length;
  const plate = samplePlate(res.radii, founders, (run.seed || 1) * 1009 + o * 53 + n * 7 + 1);
  const box = el('div', { class: 'set-photo' });
  box.appendChild(el('p', { class: 'set-photo-title', text: 'Simulated photo of one dish' }));
  box.appendChild(el('p', { class: 'hint', text:
    `The ${plate.colonies.length.toLocaleString('en-US')} colonies that ${plate.foundersPlated} plated founders would make, sampled from this set's ${res.radii.length.toLocaleString('en-US')} counted colonies and drawn at their model radii. ` +
    (plate.foundersPlated < 150 ? 'Fewer than 150 founders are plated because these colonies are large; more would crowd the dish. ' : '') +
    'The model grows each colony alone, so the picture shows sizes, not how neighbors would compete.' }));
  drawDish(box, plate, { size: 300, zoomMm: 16, label: `Simulated photo of ${setLabel(run.grid, o, n) || 'the colony set'}` });
  return box;
}

export { setLabel, renderResults, renderOverview, fitGlyph, mixtureNote, renderSummaryTable, renderSetDetail };
