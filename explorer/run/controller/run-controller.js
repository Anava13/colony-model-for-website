/* Explorer run controller: splits a run across background workers, or
   runs on the page where workers are blocked, and tracks progress. */

import { runBatch } from '../../../engine/index.js';
import { TRAJECTORY_PRESETS } from '../../presets/model/presets.js';
import { renderResults } from '../../results/view/results-view.js';
import { fitter } from './fitter.js';
import { workersAvailable, makeWorker } from './workers.js';
import { readUniversal } from '../../settings/controller/settings-controller.js';
import { state } from '../../state/model/state.js';
import { compileTree, controlCell } from '../../trajectory/model/tree.js';
import { $ } from '../../../shared/view/dom.js';
import { scrollToElement } from '../../../shared/view/scroll.js';

/* ================= Running ================= */


function runBuilder() {
  const u = readUniversal();
  const cell = compileTree(state.tree, state.arrested, u);
  delete cell._layout;
  const grid = { name: 'Builder', ordinal: [''], nominal: ['Trajectory'], cells: [[cell]] };
  if (u.control) { grid.nominal.push('Flat control'); grid.cells[0].push(controlCell(u)); }
  const preset = TRAJECTORY_PRESETS.find(p => p.id === state.presetId);
  startRun(grid, preset ? preset.title : 'Custom trajectory', state.presetId === 'custom' ? 'Custom' : state.presetId);
}

function startRun(grid, label, id) {
  if (state.running) return;
  const u = readUniversal();
  const items = [];
  for (let o = 0; o < grid.ordinal.length; o++) for (let n = 0; n < grid.nominal.length; n++) items.push({ o: o, n: n, cell: grid.cells[o][n] });
  const nW = Math.max(1, Math.min(items.length, 8, navigator.hardwareConcurrency || 2));
  const batches = Array.from({ length: nW }, () => []);
  items.forEach((it, i) => batches[i % nW].push(it));
  const results = grid.ordinal.map(() => new Array(grid.nominal.length));
  let done = 0, finished = 0;
  state.running = true; setRunning(true, items.length);
  const t0 = performance.now();
  // The run simulates and counts modes only. Mixture fits are lazy: each
  // set is fitted when it is shown or when Fit all is pressed (see Fitter).
  const job = (items_) => ({ seed: u.seed, sweeps: 0, methods: [], items: items_ });
  if (!workersAvailable()) {
    // Some hosts (sandboxed frames, old browsers) block workers.
    // The engine then runs on the page, one colony set at a time, yielding
    // between sets so the progress bar and Cancel stay responsive.
    let i = 0;
    const token = {}; state.mainRun = token;
    const step = () => {
      if (state.mainRun !== token) return;
      if (i >= items.length) { state.mainRun = null; finishRun(grid, results, label, id, u); return; }
      try {
        runBatch(job([items[i]]), (m) => { if (m.type === 'cell') { results[m.o][m.n] = { radii: m.radii, pool_cells: m.pool_cells, analysis: m.analysis, fit: 'none' }; done++; updateProgress(done, items.length, t0); } });
      } catch (err) { state.mainRun = null; stopRun(); alertRun('The run stopped with an error: ' + err.message); return; }
      i++; setTimeout(step, 0);
    };
    $('#run-status').textContent += ' This page cannot start background workers here, so the run uses one core and the page may respond slowly.';
    setTimeout(step, 30);
    return;
  }
  state.workers = batches.map(batch => {
    const w = makeWorker();
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'cell') {
        results[m.o][m.n] = { radii: m.radii, pool_cells: m.pool_cells, analysis: m.analysis, fit: 'none' };
        done++; updateProgress(done, items.length, t0);
      } else if (m.type === 'batchDone') {
        w.terminate(); finished++;
        if (finished === batches.length) finishRun(grid, results, label, id, u);
      } else if (m.type === 'error') { stopRun(); alertRun('The run stopped with an error: ' + m.message); }
    };
    w.onerror = (err) => { stopRun(); alertRun('The run stopped with an error: ' + (err.message || 'worker failed')); };
    w.postMessage(job(batch));
    return w;
  });
}

function stopRun() { state.mainRun = null; state.workers.forEach(w => w.terminate()); state.workers = []; state.running = false; setRunning(false); }
function alertRun(msg) { $('#run-status').textContent = msg; }
function setRunning(on, total) {
  $('#run').disabled = on; $('#preset-go').disabled = on;
  $('#cancel').hidden = !on; $('#progress').hidden = !on;
  if (on) { $('#progress-bar').style.width = '0%'; $('#run-status').textContent = `Simulating ${total} colony set${total === 1 ? '' : 's'}…`; }
}
function updateProgress(done, total, t0) {
  $('#progress-bar').style.width = (100 * done / total).toFixed(1) + '%';
  const el_ = (performance.now() - t0) / 1000, eta = done ? el_ / done * (total - done) : 0;
  $('#run-status').textContent = `${done} of ${total} colony sets done` + (done < total && done > 0 ? `, about ${Math.ceil(eta)} s left` : '');
}

function finishRun(grid, results, label, id, u) {
  state.running = false; setRunning(false);
  fitter.reset();
  const fitOn = u.methods.length > 0 && u.sweeps > 0;
  state.run = { grid: grid, results: results, label: label, id: id, seed: u.seed, sweeps: fitOn ? u.sweeps : 0, methods: u.methods };
  const all = [];
  for (let o = 0; o < grid.ordinal.length; o++) for (let n = 0; n < grid.nominal.length; n++) {
    all.push([o, n]);
    if (!fitOn) results[o][n].fit = 'off';
  }
  state.selected = all.length <= 4 ? all : [all[0]];
  // The results appear below the builder, out of view. Say so, and offer a
  // jump back to them in case the reader scrolls away.
  const status = $('#run-status');
  status.textContent = `Done: ${label}, ${all.length} plate${all.length === 1 ? '' : 's'}. The results are below. `;
  const jump = document.createElement('button');
  jump.type = 'button'; jump.className = 'link'; jump.textContent = 'Jump to the results';
  jump.addEventListener('click', () => scrollToElement($('#results')));
  status.appendChild(jump);
  fitter.request(state.selected, true);
  renderResults();
  scrollToElement($('#results'));
}

export { runBuilder, startRun, stopRun, alertRun, setRunning, updateProgress, finishRun };
