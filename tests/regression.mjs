/* Regression test: run with `node tests/regression.mjs` from the repo root.

   The lesson quotes values that Supplemental 1 of the dissertation reports
   for named presets at seed 1. This script reruns those presets and checks
   every value. It fails if an edit to the engine changes any of them, for
   example by changing the order of random draws. A failure means the
   lesson text and the frozen dissertation copy no longer match this model. */

import { runPreset, runFlat, runFounderClasses } from '../explorer/api.js';

const checks = [];
function expect(label, actual, wanted) {
  const ok = Math.round(actual) === wanted;
  checks.push(ok);
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}: ${Math.round(actual)}${ok ? '' : ` (expected ${wanted})`}`);
}

const control = runPreset('flat_control');
expect('control, colonies counted', control.n, 694);
expect('control, median radius', control.median, 1000);
expect('control, mean radius', control.mean, 984);
expect('control, peaks', control.nPeaks, 1);

const low = runFlat(0.70, 0, 1);
expect('flat 0.70, median radius', low.median, 438);

const q1 = runPreset('quad_1'), q2 = runPreset('quad_2');
expect('high phi low eps, CV x 100', q1.cv * 100, 23);
expect('high phi high eps, CV x 100', q2.cv * 100, 49);
expect('high phi low eps, median', q1.median, 999);
expect('high phi high eps, median', q2.median, 733);

const lin = runPreset('linear_decline_L14'), step = runPreset('step_decline_L14');
expect('linear decline, colonies', lin.n, 793);
expect('step decline, colonies', step.n, 794);
expect('linear decline, median', lin.median, 1001);
expect('step decline, median', step.median, 977);

expect('bottleneck level 7, median', runPreset('bottleneck_L7').median, 255);

const up = runPreset('branch_A'), down = runPreset('branch_C');
expect('branch up, median with branch', up.split.medWith, 1945);
expect('branch up, median without', up.split.medWithout, 996);
expect('branch up, peaks', up.nPeaks, 2);
expect('branch down, median with branch', down.split.medWith, 4654);
expect('branch down, median without', down.split.medWithout, 4728);
expect('branch down, peaks', down.nPeaks, 1);

[[0.73, 1], [0.72, 1], [0.71, 1], [0.70, 2], [0.69, 2]].forEach(([phi, peaks]) => {
  expect(`founder classes 0.75 and ${phi} at 50 percent, peaks`, runFounderClasses(0.75, phi, 0.5).nPeaks, peaks);
});
expect('founder classes 0.75 and 0.70, ratio x 100', runFounderClasses(0.75, 0.70, 0.5).ratio * 100, 44);

const failed = checks.filter(x => !x).length;
console.log(failed ? `\n${failed} of ${checks.length} checks failed.` : `\nAll ${checks.length} checks passed.`);
process.exit(failed ? 1 : 0);
