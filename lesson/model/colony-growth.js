/* Lesson model: one colony grown for all 40 rounds (step 1).

   The first rounds are grown cell by cell with growTree, so the view can
   draw every cell. After that a colony holds too many cells to draw, so the
   model follows each lineage instead: one lineage for every cell that is
   still dividing at the end of the tree rounds. Each round, each dividing
   cell of a lineage succeeds with chance phi. The number of successes is
   drawn from a binomial distribution (the count of successes among n tries
   that each succeed with the same chance). Successes become two dividing
   cells; failures become stopped cells that stay in the lineage.

   Every cell counts toward colony size, dividing or stopped. The colony's
   final cell count becomes a radius through the half-sphere relation of
   step 2, r = cube root of (3n / 2 pi iota). */

import { growTree } from './cell-tree.js';

const ROUNDS = 40, TREE_ROUNDS = 4, PACKING = 0.0113, THRESHOLD_UM = 50;

function binomial(n, p, random) {
  // Successes among n tries. Small n: one draw per try. Large n: the normal
  // approximation, which is accurate once n is in the dozens.
  if (p >= 1) return n;
  if (p <= 0 || n === 0) return 0;
  if (n <= 60) { let k = 0; for (let i = 0; i < n; i++) if (random() < p) k++; return k; }
  const u = 1 - random(), v = random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.max(0, Math.min(n, Math.round(n * p + z * Math.sqrt(n * p * (1 - p)))));
}

function radiusOf(cells) {
  return Math.cbrt(3 * cells / (2 * Math.PI * PACKING));
}

function growColony(phi, random) {
  random = random || Math.random;
  const tree = growTree(TREE_ROUNDS, phi, random);

  // Colony total during the tree rounds: the cells in each row, plus the
  // stopped cells from earlier rows, which stay in the colony.
  const totals = [];
  let stoppedSoFar = 0;
  tree.rows.forEach(row => {
    totals.push(row.length + stoppedSoFar);
    stoppedSoFar += row.filter(c => !c.dividing).length;
  });
  const treeStopped = stoppedSoFar;

  // One lineage per cell still dividing after the tree rounds.
  const lineages = tree.rows[TREE_ROUNDS].filter(c => c.dividing).map(c => {
    const cells = [], dividing = [];
    let d = 1, stopped = 0;
    cells[TREE_ROUNDS] = 1; dividing[TREE_ROUNDS] = 1;
    for (let r = TREE_ROUNDS + 1; r <= ROUNDS; r++) {
      const s = binomial(d, phi, random);
      stopped += d - s; d = 2 * s;
      cells[r] = d + stopped; dividing[r] = d;
    }
    // stopRound: the round its last dividing cell stopped, or -1.
    return { cell: c, cells: cells, dividing: dividing, stopRound: dividing.indexOf(0, TREE_ROUNDS) };
  });

  for (let r = TREE_ROUNDS + 1; r <= ROUNDS; r++) {
    totals[r] = treeStopped + lineages.reduce((a, l) => a + l.cells[r], 0);
  }
  const final = totals[ROUNDS], radius = radiusOf(final);

  // The round when the colony's last dividing cell stopped, or -1 if some
  // cells were still dividing at round 40.
  let stopRound = -1;
  if (!lineages.length) {
    stopRound = tree.rows.findIndex(row => row.length && row.every(c => !c.dividing));
  } else if (lineages.every(l => l.stopRound > 0)) {
    stopRound = Math.max(...lineages.map(l => l.stopRound));
  }

  return {
    phi: phi, tree: tree, lineages: lineages, totals: totals, final: final, radius: radius,
    counted: radius >= THRESHOLD_UM, stopRound: stopRound
  };
}

export { growColony, radiusOf, ROUNDS, TREE_ROUNDS, THRESHOLD_UM, PACKING };
