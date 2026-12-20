/* Engine model: the branching process.
   Every round, each dividing cell attempts one division. A success adds
   two dividing cells; a failure adds one arrested cell. After the last
   round, the colony's cell count becomes a radius. */

function drawEffectiveP(rng, p, eps, minKappa) {
  if (eps <= 0 || p <= 0 || p >= 1) return p;
  const maxSpread = Math.sqrt(p * (1 - p));
  if (eps >= maxSpread) return p;
  const kappa = p * (1 - p) / (eps * eps) - 1;
  if (kappa < minKappa) return p;
  return rng.beta(p * kappa, (1 - p) * kappa);
}

function divideOnce(rng, S, pEff, approxThreshold) {
  if (S <= 0) return [0, 0];
  let succ;
  if (S > approxThreshold) {
    const mu = S * pEff, sd = Math.sqrt(S * pEff * (1 - pEff));
    succ = Math.max(0, Math.min(S, Math.round(mu + sd * rng.normal())));
  } else {
    succ = rng.binomial(S, pEff);
  }
  return [succ, S - succ];
}
function cellsToRadius(n, packing) {
  if (n <= 0) return 0;
  return Math.cbrt((3 * n) / (2 * Math.PI * packing));
}

function simulateColonySet(rng, cell) {
  const u = cell.universal, pools = cell.pools, events = cell.branch_events || [];
  const nP = pools.length, nE = events.length, v = u.v;
  const radii = [], poolCells = [];
  let nSim = u.n_colonies;
  // Founders whose colony stayed below the detection limit, split by why:
  // every lineage stopped dividing, or still dividing but too small. These
  // counts are read after the loop and draw no random numbers, so they
  // leave every result unchanged.
  let nStopped = 0, nSmall = 0;
  for (let c = 0; c < nSim; c++) {
    const S = new Array(nP), A = new Array(nP).fill(0);
    for (let i = 0; i < nP; i++) S[i] = pools[i].initial_S;
    const triggered = new Array(nE).fill(false);
    for (let r = 1; r <= v; r++) {
      for (let i = 0; i < nP; i++) {
        if (S[i] > 0) {
          const pe = drawEffectiveP(rng, pools[i].p_traj[r - 1], pools[i].eps_traj[r - 1], u.min_kappa);
          const d = divideOnce(rng, S[i], pe, u.approx_threshold);
          S[i] = 2 * d[0]; A[i] += d[1];
        }
      }
      for (let e = 0; e < nE; e++) {
        const ev = events[e];
        const er = ev.eligible_rounds;
        if (r < er[0] || r > er[er.length - 1]) continue;
        const src = ev.source_compartment === 'dividing' ? S[ev.source_pool] : A[ev.source_pool];
        if (src <= 0) continue;
        let xfer = 0;
        if (ev.mode === 'per_cell') {
          xfer = rng.binomial(src, ev.probability);
        } else if (!triggered[e] && rng.uniform() < ev.probability) {
          xfer = 1;
        }
        if (xfer > 0) {
          if (ev.source_compartment === 'dividing') S[ev.source_pool] -= xfer; else A[ev.source_pool] -= xfer;
          S[ev.target_pool] += xfer;
          triggered[e] = true;
        }
      }
    }
    let total = 0; const pc = new Array(nP);
    for (let i = 0; i < nP; i++) { pc[i] = S[i] + A[i]; total += pc[i]; }
    const radius = cellsToRadius(total, u.packing_density);
    if (radius >= u.detection_limit) { radii.push(radius); poolCells.push(pc); }
    else if (S.every(x => x <= 0)) nStopped++;
    else nSmall++;
  }
  return { radii: radii, pool_cells: poolCells, n_simulated: nSim, n_stopped: nStopped, n_small: nSmall };
}

export { drawEffectiveP, divideOnce, cellsToRadius, simulateColonySet };
