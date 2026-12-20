/* Engine model: run a batch of colony sets, each on its own stream. */

import { makeRng } from './random.js';
import { cellSeed } from './cells.js';
import { simulateColonySet } from './simulate.js';
import { analyzeColonySet } from './analysis.js';

function runBatch(job, post) {
  for (const item of job.items) {
    const rng = makeRng(cellSeed(job.seed, item.o, item.n));
    const sim = simulateColonySet(rng, item.cell);
    const analysis = analyzeColonySet(rng, sim, job.sweeps, job.methods);
    post({ type: 'cell', o: item.o, n: item.n, radii: sim.radii, pool_cells: sim.pool_cells, analysis: analysis });
  }
  post({ type: 'batchDone' });
}

export { runBatch };
