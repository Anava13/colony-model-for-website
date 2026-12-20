/* Engine model: colony-set descriptions.
   A "cell" here is a colony-set description the simulator runs: the
   universal settings (colonies, rounds, detection limit), the pools of
   dividing cells, and the branch events that move cells between pools.
   cellSeed gives each colony set its own random stream. */

function makeUniversal(nColonies, v, detectionLimit) {
  return { n_colonies: nColonies, v: v, detection_limit: detectionLimit,
           packing_density: 0.0113, approx_threshold: 500, min_kappa: 2 };
}

function buildPool(pTraj, epsTraj, label, color, initialS) {
  return { p_traj: pTraj, eps_traj: epsTraj, label: label, color: color, initial_S: initialS };
}

function buildBranchEvent(sourcePool, sourceCompartment, targetPool, mode, probability, eligibleRounds) {
  return { source_pool: sourcePool, source_compartment: sourceCompartment, target_pool: targetPool,
           mode: mode, probability: probability, eligible_rounds: eligibleRounds };
}

const BASE_COLOR = [0.30, 0.45, 0.75];
const BRANCH_COLOR = [0.75, 0.55, 0.10];

function cellSeed(seed, o, n) {
  // Each colony set gets its own stream, so results do not depend on
  // how colony sets are split across workers.
  let h = (seed >>> 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (o + 1), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (n + 1) * 0x27d4eb2d, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

export { makeUniversal, buildPool, buildBranchEvent, BASE_COLOR, BRANCH_COLOR, cellSeed };
