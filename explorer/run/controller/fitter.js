/* Explorer fit controller: lazy mixture fitting, one colony set at a time. */

import { fitJob } from '../../../engine/index.js';
import { renderResults } from '../../results/view/results-view.js';
import { workersAvailable, makeWorker } from './workers.js';
import { state } from '../../state/model/state.js';
import { $ } from '../../../shared/view/dom.js';

/* ================= Lazy mixture fitting =================
   Simulation takes milliseconds per colony set; the mixture fit (125 EM
   fits per method) takes seconds. Each set is fitted when it is shown, or
   for every set with Fit all, and the fit is kept with the run so it is
   never recalculated. A fit's random stream depends only on the seed and
   the set's position, so the order of fitting does not change the result.
   Fit states: none, queued, running, done, off. */

const fitter = {
  queue: [], workers: [], idle: [], url: undefined, mainBusy: false, renderTimer: null,
  reset() {
    this.workers.forEach(w => w.terminate());
    this.workers = []; this.idle = []; this.queue = []; this.mainBusy = false;
  },
  stop() {
    // Clear the queue and stop fits in progress; finished fits stay saved.
    const run = state.run; if (!run) return;
    this.reset();
    eachSet(run, r => { if (r.fit === 'queued' || r.fit === 'running') r.fit = 'none'; });
    this.changed(true);
  },
  request(pairs, front) {
    const run = state.run; if (!run) return;
    const add = [];
    pairs.forEach(([o, n]) => {
      const r = run.results[o][n];
      if (r.fit === 'none') { r.fit = 'queued'; add.push([o, n]); }
      else if (r.fit === 'queued' && front) {
        // move to the front so the set on screen is fitted next
        this.queue = this.queue.filter(([a, b]) => a !== o || b !== n); add.push([o, n]);
      }
    });
    this.queue = front ? add.concat(this.queue) : this.queue.concat(add);
    this.pump();
    this.changed(false);
  },
  ensureWorkers() {
    if (this.url === undefined) {
      this.url = workersAvailable();
    }
    if (!this.url || this.workers.length) return;
    const nW = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 2));
    for (let i = 0; i < nW; i++) {
      const w = makeWorker();
      w.onmessage = (e) => this.receive(w, e.data);
      w.onerror = (err) => this.receive(w, { type: 'error', o: w._job && w._job[0], n: w._job && w._job[1], message: err.message || 'worker failed' });
      this.workers.push(w); this.idle.push(w);
    }
  },
  jobFor(o, n) {
    const run = state.run;
    return { kind: 'fit', o: o, n: n, seed: run.seed, sweeps: run.sweeps, methods: run.methods, radii: run.results[o][n].radii };
  },
  pump() {
    if (!this.queue.length) return;
    this.ensureWorkers();
    const run = state.run;
    if (this.url) {
      while (this.idle.length && this.queue.length) {
        const w = this.idle.pop(), [o, n] = this.queue.shift();
        run.results[o][n].fit = 'running'; w._job = [o, n];
        w.postMessage(this.jobFor(o, n));
      }
    } else if (!this.mainBusy) {
      // No workers on this host: fit on the page, one set per tick.
      this.mainBusy = true;
      const [o, n] = this.queue.shift();
      run.results[o][n].fit = 'running'; this.changed(false);
      setTimeout(() => {
        let m;
        try { m = fitJob(this.jobFor(o, n)); } catch (err) { m = { type: 'error', o: o, n: n, message: err.message }; }
        this.mainBusy = false;
        if (state.run === run) this.receive(null, m);
      }, 20);
    }
  },
  receive(w, m) {
    const run = state.run;
    if (w) { w._job = null; this.idle.push(w); }
    if (!run || m.o === undefined) { this.pump(); return; }
    const r = run.results[m.o][m.n];
    if (m.type === 'fit') { r.analysis.mixture = m.mixture; r.analysis.alternatives = m.alternatives; r.fit = 'done'; }
    else { r.fit = 'none'; $('#fit-status').textContent = 'A mixture fit stopped with an error: ' + m.message; }
    this.pump();
    this.changed(state.selected.some(([a, b]) => a === m.o && b === m.n) || state.metric === 'k');
  },
  changed(full) {
    // Status line and map icons update in place; the plots redraw only
    // when a set on screen changes, at most four times a second.
    updateFitStatus();
    if (!full) return;
    if (this.renderTimer) return;
    this.renderTimer = setTimeout(() => { this.renderTimer = null; renderResults(); }, 250);
  }
};

function eachSet(run, f) { run.results.forEach((row, o) => row.forEach((r, n) => f(r, o, n))); }

function fitCounts(run) {
  const c = { none: 0, queued: 0, running: 0, done: 0, off: 0, total: 0 };
  eachSet(run, r => { c[r.fit]++; c.total++; });
  return c;
}

function updateFitStatus() {
  const run = state.run, out = $('#fit-status'); if (!run || !out) return;
  const c = fitCounts(run);
  if (c.off) out.textContent = 'Mixture fitting is off for this run.';
  else out.textContent = `Mixture fits: ${c.done} of ${c.total} done` + (c.running + c.queued ? `, ${c.running} running, ${c.queued} waiting.` : '.');
  const all = $('#fit-all'), stop = $('#fit-stop');
  if (all) all.disabled = !!c.off || c.none === 0;
  if (stop) stop.hidden = c.running + c.queued === 0;
  document.querySelectorAll('.heatmap .fit-icon[data-o]').forEach(ic => {
    const r = run.results[+ic.dataset.o][+ic.dataset.n];
    ic.setAttribute('class', 'fit-icon ' + r.fit);
  });
}

export { fitter, eachSet, fitCounts, updateFitStatus };
