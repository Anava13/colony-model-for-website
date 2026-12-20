/* Engine model: lineage readouts.
   A colony that received a branch event holds cells in more than one
   pool. These functions report each colony's share of cells in each
   pool, and compare colonies with branch cells against colonies without. */

import { median } from './statistics.js';

function poolShares(poolCells) {
  // The fraction of each colony's cells in each pool.
  return poolCells.map(pc => { const t = pc.reduce((a, b) => a + b, 0) || 1; return pc.map(c => c / t); });
}

function branchSplit(sim) {
  // Colonies with and without branch cells, by final cell counts. Pool 0 is
  // the baseline; every other pool is a branch lineage.
  const withB = [], without = [], allMoved = [], kept = [];
  let majority = 0;
  sim.radii.forEach((r, i) => {
    const pc = sim.pool_cells[i], branch = pc.slice(1).reduce((a, b) => a + b, 0), tot = pc.reduce((a, b) => a + b, 0);
    (branch > 0 ? withB : without).push(r);
    if (branch / tot > 0.5) majority++;
    // A baseline pool left with fewer than 100 cells kept no dividing cell.
    (pc[0] < 100 ? allMoved : kept).push(r);
  });
  const n = sim.radii.length;
  return { nWith: withB.length, nWithout: without.length,
           medWith: withB.length ? median(withB) : NaN, medWithout: without.length ? median(without) : NaN,
           shareWith: n ? withB.length / n : NaN, shareMajority: n ? majority / n : NaN,
           shareAllMoved: n ? allMoved.length / n : NaN,
           medAllMoved: allMoved.length ? median(allMoved) : NaN, medKept: kept.length ? median(kept) : NaN };
}

function binComposition(radii, shares, edges) {
  // Per log-radius bin: the colony count, split by the summed pool share of
  // its colonies, so the parts of a bin add up to its count.
  const nB = edges.length - 1, nP = shares.length ? shares[0].length : 1, w = edges[1] - edges[0];
  const bins = []; for (let b = 0; b < nB; b++) bins.push({ count: 0, parts: new Array(nP).fill(0) });
  radii.forEach((r, i) => {
    const b = Math.max(0, Math.min(nB - 1, Math.floor((Math.log(r) - edges[0]) / w)));
    bins[b].count++;
    shares[i].forEach((f, p) => { bins[b].parts[p] += f; });
  });
  return bins;
}

export { poolShares, branchSplit, binComposition };
