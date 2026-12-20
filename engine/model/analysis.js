/* Engine model: analysis of one simulated colony set, and the lazy
   mixture-fit job the explorer sends to background workers. */

import { mean, median, std, skewness } from './statistics.js';
import { detectModes } from './readouts.js';
import { fitMixtures } from './mixture.js';
import { makeRng } from './random.js';
import { cellSeed } from './cells.js';

/* ---------------- Analysis of one colony set ---------------- */

function analyzeColonySet(rng, sim, sweeps, methods) {
  // methods: subset of ['LogNormal', 'Gaussian']. With both, the fit with the
  // lower AIC on the radius scale is kept.
  methods = methods && methods.length ? methods : ['LogNormal'];
  const r = sim.radii;
  const out = {
    n: r.length, n_simulated: sim.n_simulated,
    mean: r.length ? mean(r) : NaN, median: r.length ? median(r) : NaN,
    cv: r.length > 1 ? std(r) / mean(r) : NaN, skew: r.length > 2 ? skewness(r) : NaN
  };
  out.modes = detectModes(r);
  out.mixture = null; out.alternatives = [];
  if (sweeps > 0) Object.assign(out, fitMixtures(rng, r, sweeps, methods));
  return out;
}

function fitJob(job) {
  // Lazy mixture fit for one colony set. Its random stream is derived from
  // the seed and the set's position, so a fit gives the same result
  // whenever and wherever it runs.
  const rng = makeRng((cellSeed(job.seed, job.o, job.n) ^ 0x5bd1e995) >>> 0);
  const methods = job.methods && job.methods.length ? job.methods : ['LogNormal'];
  const f = fitMixtures(rng, job.radii, job.sweeps, methods);
  return { type: 'fit', o: job.o, n: job.n, mixture: f.mixture, alternatives: f.alternatives };
}

export { analyzeColonySet, fitJob };
