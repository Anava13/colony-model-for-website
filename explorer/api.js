/* Explorer API: the only functions the lesson may call.
   The lesson never reaches into the builder, the run controller, or the
   results views. It runs colony sets through these functions and opens
   the explorer through them. If the explorer's internals change, the
   lesson keeps working as long as these functions behave the same.

   Every run here uses the stream the builder gives its first colony set,
   so a preset run at seed 1 returns the values Supplemental 1 reports. */

import { runColonySet, makeUniversal, detectModes, median, mean, std,
         poolShares, branchSplit, binComposition } from '../engine/index.js';
import { TRAJECTORY_PRESETS } from './presets/model/presets.js';
import { compileTree, chain, F, R, simpleBranch, cloneTree, poolStartRounds } from './trajectory/model/tree.js';
import { state } from './state/model/state.js';
import { writeUniversal } from './settings/controller/settings-controller.js';
import { renderBuilder } from './builder/view/builder-view.js';
import { startExplorer } from './controller/explorer-controller.js';

const DEFAULT_U = { n: 1000, v: 40, det: 50 };

function trajectoryOf(cell) {
  // Each pool's division chance and variation from the round it starts,
  // and a move for each branch event. A single pool is a shared
  // trajectory; with more, pool 0 is the baseline and the rest branches.
  const sr = poolStartRounds(cell), v = cell.universal.v;
  const pools = cell.pools.map((p, i) => ({
    role: cell.pools.length === 1 ? 'shared' : i === 0 ? 'baseline' : 'branch',
    start: Number.isFinite(sr[i]) ? sr[i] : null, phi: p.p_traj.slice(), eps: p.eps_traj.slice()
  })).filter(p => p.start !== null);
  const moves = cell.branch_events.map(ev => {
    const r = ev.eligible_rounds[0];
    return { round: r, from: cell.pools[ev.source_pool].p_traj[r - 1], to: cell.pools[ev.target_pool].p_traj[Math.min(r, v) - 1] };
  });
  return { v: v, pools: pools, moves: moves };
}

function summarize(cell, run) {
  // Plain numbers the lesson quotes, plus what its figures draw.
  const r = run.sim.radii;
  return {
    cell: cell, radii: r, poolCells: run.sim.pool_cells, shares: poolShares(run.sim.pool_cells),
    n: r.length, nSimulated: run.sim.n_simulated, nStopped: run.sim.n_stopped, nSmall: run.sim.n_small, median: run.analysis.median, mean: run.analysis.mean,
    cv: run.analysis.cv, peaks: run.analysis.modes.peaks.map(p => p.x), nPeaks: run.analysis.modes.n_modes,
    split: cell.pools.length > 1 ? branchSplit(run.sim) : null, traj: trajectoryOf(cell)
  };
}

function runTree(tree, u, seed) {
  const cell = compileTree(tree, [], u || DEFAULT_U); delete cell._layout;
  return summarize(cell, runColonySet(cell, seed === undefined ? 1 : seed));
}

function runPreset(id, seed) {
  const p = TRAJECTORY_PRESETS.find(x => x.id === id);
  if (!p) throw new Error('Unknown preset ' + id);
  return runTree(p.tree(), p.u, seed);
}

function runFlat(phi, eps, seed, n, det) {
  // A shared trajectory: every colony at division chance phi with
  // variation eps for 40 rounds. det is the detection threshold in um.
  return runTree(chain([F(phi, eps || 0, 40)]), { n: n || 1000, v: 40, det: det || 50 }, seed);
}

function runShift(from, to, shape, seed) {
  // A shared trajectory that moves from one division chance to another
  // over 40 rounds: 'steady' ramps every round, 'sudden' steps at round 20.
  const tree = shape === 'sudden' ? chain([F(from, 0, 20), F(to, 0, 20)]) : chain([R(from, to, 0, 40)]);
  return runTree(tree, DEFAULT_U, seed);
}

function runBranch(base, post, round, p, mode, seed) {
  return runTree(simpleBranch(base, post, round, p, mode), DEFAULT_U, seed);
}

function runFounderClasses(phiHigh, phiLow, shareLow, seeds) {
  // Two founder classes on one plate: each class runs as its own flat
  // colony set, then the radii are pooled. The supplemental used seeds 11
  // (class at 0.75) and 12 (lower class).
  seeds = seeds || [11, 12];
  const nLow = Math.round(1000 * shareLow), nHigh = 1000 - nLow;
  const hi = runFlat(phiHigh, 0, seeds[0], nHigh), lo = runFlat(phiLow, 0, seeds[1], nLow);
  const radii = hi.radii.concat(lo.radii);
  const shares = hi.radii.map(() => [1, 0]).concat(lo.radii.map(() => [0, 1]));
  const modes = detectModes(radii);
  return { radii: radii, shares: shares, n: radii.length, nHigh: hi.n, nLow: lo.n,
           medHigh: hi.median, medLow: lo.median, ratio: lo.median / hi.median,
           median: median(radii), peaks: modes.peaks.map(p => p.x), nPeaks: modes.n_modes,
           traj: { v: 40, moves: [], pools: [
             { role: 'baseline', start: 1, phi: new Array(40).fill(phiHigh), eps: new Array(40).fill(0) },
             { role: 'branch', start: 1, phi: new Array(40).fill(phiLow), eps: new Array(40).fill(0) }] } };
}

function openExplorer(presetId) {
  // Show the full model, loaded with a trajectory preset when one is named.
  startExplorer();
  const p = TRAJECTORY_PRESETS.find(x => x.id === presetId);
  if (p) {
    state.tree = cloneTree(p.tree()); state.arrested = []; state.sel = null; state.presetId = p.id;
    writeUniversal(p.u);
    const sel = document.querySelector('#preset'); if (sel) { sel.value = 't:' + p.id; sel.dispatchEvent(new Event('change')); }
  }
  renderBuilder();
}

export { trajectoryOf, runPreset, runTree, runFlat, runShift, runBranch, runFounderClasses, openExplorer,
         binComposition, mean, std };
