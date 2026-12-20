/* Explorer export controller: radii as CSV and the summary as JSON. */

import { state } from '../../state/model/state.js';
import { el } from '../../../shared/view/dom.js';

/* ================= Export ================= */

function download(name, text, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportCSV() {
  const run = state.run; if (!run) return;
  const lines = ['row,column,radius_um'];
  run.grid.ordinal.forEach((ol, o) => run.grid.nominal.forEach((nl, n) => run.results[o][n].radii.forEach(x => lines.push(`"${ol}","${nl}",${x.toFixed(2)}`))));
  download(`${run.id}_seed${run.seed}_radii.csv`, lines.join('\n'), 'text/csv');
}
function exportJSON() {
  const run = state.run; if (!run) return;
  const sets = [];
  run.grid.ordinal.forEach((ol, o) => run.grid.nominal.forEach((nl, n) => {
    const a = run.results[o][n].analysis, c = run.grid.cells[o][n];
    sets.push({ row: ol, column: nl, measurable: a.n, simulated: a.n_simulated, median_um: a.median, mean_um: a.mean, cv: a.cv,
      modes: a.modes.n_modes, mode_radii_um: (a.modes.peaks || []).map(p => p.x),
      mixture_status: run.results[o][n].fit === 'done' ? 'fitted' : run.results[o][n].fit === 'off' ? 'off' : 'not fitted',
      mixture: run.results[o][n].fit === 'done' ? a.mixture : null,
      universal: c.universal, pools: c.pools, branch_events: c.branch_events });
  }));
  download(`${run.id}_seed${run.seed}_summary.json`, JSON.stringify({ preset: run.id, label: run.label, seed: run.seed, mixture_sweeps: run.sweeps, mixture_methods: run.methods, colony_sets: sets }, null, 1), 'application/json');
}

export { download, exportCSV, exportJSON };
