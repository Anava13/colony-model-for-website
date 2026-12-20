/* Engine model: run one colony set the way the explorer's builder runs its
   first set (stream position 0, 0). The values the supplemental reports
   for a named preset come from this run at seed 1. */

import { makeRng } from './random.js';
import { cellSeed } from './cells.js';
import { simulateColonySet } from './simulate.js';
import { analyzeColonySet } from './analysis.js';

function runColonySet(cell, seed) {
  const rng = makeRng(cellSeed(seed, 0, 0));
  const sim = simulateColonySet(rng, cell);
  return { sim: sim, analysis: analyzeColonySet(rng, sim, 0, []) };
}

export { runColonySet };
