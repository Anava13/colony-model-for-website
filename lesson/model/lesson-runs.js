/* Lesson model: the plates the lesson shows.

   Each plate is one run through the explorer's API, named by a short key
   that steps.js uses. A run is made the first time a step asks for it and
   kept, so going back and forth between steps never reruns a plate. All
   runs use seed 1, so the numbers match Supplemental 1. */

import { runPreset, runFlat, runFounderClasses } from '../../explorer/api.js';

const RECIPES = {
  control: () => runPreset('flat_control'),
  flat070: () => runFlat(0.70, 0, 1),
  quad1: () => runPreset('quad_1'),
  quad2: () => runPreset('quad_2'),
  linear: () => runPreset('linear_decline_L14'),
  step: () => runPreset('step_decline_L14'),
  bottleneck: () => runPreset('bottleneck_L7'),
  branchUp: () => runPreset('branch_A'),
  branchDown: () => runPreset('branch_C'),
  founders070: () => runFounderClasses(0.75, 0.70, 0.5)
};

const cache = new Map();

function getRun(key) {
  if (!cache.has(key)) {
    const recipe = RECIPES[key];
    if (!recipe) throw new Error('No lesson plate named ' + key);
    cache.set(key, recipe());
  }
  return cache.get(key);
}

function getFounders(lower) {
  // Founder classes at 0.75 and a lower division chance, half and half.
  const key = 'founders:' + lower.toFixed(2);
  if (!cache.has(key)) cache.set(key, runFounderClasses(0.75, lower, 0.5));
  return cache.get(key);
}

function getRuns(keys) {
  // An object of runs by key, for reveal text that quotes several plates.
  const out = {};
  keys.forEach(k => { out[k] = getRun(k); });
  return out;
}

export { getRun, getRuns, getFounders };
