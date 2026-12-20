/* Explorer trajectory view: draws phi(r) for each pool, the eps band, and
   a curve for each branch event. */

import { ARRESTED_Y, poolStartRounds } from '../model/tree.js';
import { rgb } from '../../../shared/model/format.js';
import { el, svg } from '../../../shared/view/dom.js';
import { makePlot, niceTicks, pathD } from '../../../shared/view/plot.js';

/* ================= Trajectory plot ================= */

const TRAJ_Y = [-0.12, 1.05];
const MODE_NAME = { per_colony: 'per colony', per_cell: 'per cell' };

function sigmoidPoints(fromPhi, toPhi, round, plot, n) {
  // The S curve drawn for a branch: from two rounds
  // before the event to half a round after it.
  const start = Math.max(round - 2, 0), xs = [], ys = [];
  const s0 = 1 / (1 + Math.exp(5)), s1 = 1 / (1 + Math.exp(-5));
  for (let i = 0; i <= n; i++) {
    const t = i / n, sg = (1 / (1 + Math.exp(-10 * (t - 0.5))) - s0) / (s1 - s0);
    xs.push(plot.sx(start + t * (round + 0.5 - start))); ys.push(plot.sy(fromPhi + (toPhi - fromPhi) * sg));
  }
  return { xs: xs, ys: ys };
}

function eventText(cell, ev) {
  const src = cell.pools[ev.source_pool], dst = cell.pools[ev.target_pool];
  const comp = ev.source_compartment === 'arrested' ? 'arrested cells' : 'dividing cells';
  return `${src.label} to ${dst.label}: ${MODE_NAME[ev.mode] || ev.mode}, conditional probability ${(+ev.probability).toFixed(3)}, round ${ev.eligible_rounds.join(', ')}, from ${comp}.`;
}

function drawTrajectory(container, cell, opts) {
  opts = opts || {};
  const v = cell.universal.v;
  const p = makePlot(container, { width: opts.width || 420, height: opts.height || 230, x: [0, (opts.xMax || v) + 1], y: TRAJ_Y,
    title: opts.title, xLabel: 'Division round', yLabel: 'p(success)',
    xTicks: niceTicks(0, opts.xMax || v, 8).map(t => ({ v: t, label: String(t) })), yTicks: [0, 0.25, 0.5, 0.75, 1].map(t => ({ v: t, label: t.toFixed(2) })) });
  const hasArrested = opts.showArrested || cell.branch_events.some(ev => ev.source_compartment === 'arrested');
  if (hasArrested) {
    svg('line', { x1: p.sx(1), x2: p.sx(v), y1: p.sy(ARRESTED_Y), y2: p.sy(ARRESTED_Y), class: 'arrested-line' }, p.g);
    svg('text', { x: p.sx(1) + 2, y: p.sy(ARRESTED_Y) - 3, class: 'arrested-label' }, p.g).textContent = 'arrested pool';
  }
  const sr = poolStartRounds(cell);
  cell.pools.forEach((pool, i) => {
    if (!Number.isFinite(sr[i])) return;
    const xs = [], ys = [], up = [], lo = [];
    for (let r = sr[i]; r <= v; r++) {
      xs.push(p.sx(r)); ys.push(p.sy(pool.p_traj[r - 1]));
      up.push(p.sy(Math.min(1, pool.p_traj[r - 1] + 2 * pool.eps_traj[r - 1])));
      lo.push(p.sy(Math.max(0, pool.p_traj[r - 1] - 2 * pool.eps_traj[r - 1])));
    }
    if (up.some((u, k) => u !== lo[k])) {
      svg('path', { d: pathD(xs, up) + pathD(xs.slice().reverse(), lo.slice().reverse()).replace('M', 'L') + 'Z', fill: rgb(pool.color, 0.18), stroke: 'none' }, p.g);
    }
    svg('path', { d: pathD(xs, ys), fill: 'none', stroke: rgb(pool.color), 'stroke-width': i === 0 ? 2.5 : 2 }, p.g);
  });
  const info = opts.eventInfo ? el('p', { class: 'event-info hint', text: cell.branch_events.length ? 'Select a branch curve for its event details.' : '' }) : null;
  const evLayer = svg('g', {}, p.svg);
  for (const ev of cell.branch_events) {
    const er = ev.eligible_rounds[0];
    const oy = ev.source_compartment === 'arrested' ? ARRESTED_Y : cell.pools[ev.source_pool].p_traj[er - 1];
    const ty = cell.pools[ev.target_pool].p_traj[Math.min(er, v) - 1];
    const sp = sigmoidPoints(oy, ty, er, p, 40);
    const col = rgb(cell.pools[ev.target_pool].color);
    svg('path', { d: pathD(sp.xs, sp.ys), fill: 'none', stroke: col, 'stroke-width': 1.5, 'clip-path': p.g.getAttribute('clip-path') }, evLayer);
    svg('circle', { cx: p.sx(er + 0.5), cy: p.sy(ty), r: 3, fill: col }, evLayer);
    if (opts.tooltips !== false) {
      const hit = svg('path', { d: pathD(sp.xs, sp.ys), class: 'hit', tabindex: 0, role: 'button', 'aria-label': eventText(cell, ev) }, evLayer);
      svg('title', {}, hit).textContent = eventText(cell, ev);
      if (info) {
        const show = () => { info.textContent = eventText(cell, ev); };
        hit.addEventListener('click', show);
        hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
      }
    }
  }
  if (cell.pools.length > 1 && opts.legend !== false) {
    const lg = el('div', { class: 'legend' });
    cell.pools.forEach((pool, i) => { if (Number.isFinite(sr[i])) lg.appendChild(el('span', {}, [el('i', { style: `background:${rgb(pool.color)}` }), pool.label])); });
    container.appendChild(lg);
  }
  if (info) container.appendChild(info);
  return p;
}

export { TRAJ_Y, MODE_NAME, sigmoidPoints, eventText, drawTrajectory };
