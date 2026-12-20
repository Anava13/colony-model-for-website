/* Engine: everything the explorer and the lesson may use.
   The engine imports nothing outside this folder and never touches the
   page, so it runs in a background worker, on the page, or under Node. */

export { makeRng } from './model/random.js';
export { makeUniversal, buildPool, buildBranchEvent, BASE_COLOR, BRANCH_COLOR, cellSeed } from './model/cells.js';
export { simulateColonySet, cellsToRadius } from './model/simulate.js';
export { mean, median, std, skewness, iqr, quantile } from './model/statistics.js';
export { detectModes, logHistogram, logKDE } from './model/readouts.js';
export { fitGMM1D, fitMixture, fitMixtures } from './model/mixture.js';
export { analyzeColonySet, fitJob } from './model/analysis.js';
export { buildGridScenario, constArr, singlePoolCell, branchCell } from './model/scenarios.js';
export { runBatch } from './model/batch.js';
export { poolShares, branchSplit, binComposition } from './model/lineages.js';
export { runColonySet } from './model/run-one.js';
