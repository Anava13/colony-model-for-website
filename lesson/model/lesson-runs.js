/* Lesson model: the plates the lesson shows.

   steps.js names each plate by a short spec, an array whose first entry
   says what kind of run it is:
     ['flat', phi, eps, det]                one shared phi, variation eps,
                                            detection threshold det (um)
     ['shift', from, to, 'steady'|'sudden'] phi moves from one value to another
     ['founders', phiHigh, phiLow, shareLow] two founder classes pooled
     ['branch', base, post, round, p]       a per-colony branch event
     ['preset', id]                         an explorer preset

   Every run goes through the explorer's API at seed 1, the same runs the
   dissertation's Supplemental 1 reports. A run is made the first time a
   spec is asked for and kept, so moving a slider back to a value it held
   before redraws at once. */

import { runPreset, runFlat, runShift, runBranch, runFounderClasses } from '../../explorer/api.js';

const RECIPES = {
  flat: (phi, eps, det) => runFlat(phi, eps, 1, 1000, det),
  shift: (from, to, shape) => runShift(from, to, shape, 1),
  founders: (hi, lo, share) => runFounderClasses(hi, lo, share),
  branch: (base, post, round, p) => runBranch(base, post, round, p, 'per_colony', 1),
  preset: (id) => runPreset(id, 1)
};

const cache = new Map();

function getRun(spec) {
  const key = JSON.stringify(spec);
  if (!cache.has(key)) {
    const recipe = RECIPES[spec[0]];
    if (!recipe) throw new Error('No lesson plate of kind ' + spec[0]);
    cache.set(key, recipe(...spec.slice(1)));
  }
  return cache.get(key);
}

export { getRun };
