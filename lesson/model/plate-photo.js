/* Lesson model: a petri dish of model colonies, laid out for a photo-like
   picture (step 9).

   A model plate is 1,000 founders, more than fit on one real dish, so the
   dish shows a sample: the colonies that 150 founders would have produced.
   Each sampled colony keeps its model radius exactly.

   How each colony is described, following the synthetic-plate generator
   built for QuantaColony's accuracy tests (synthetic_plates.py):
     shape   a lobed outline. Its radius at angle theta is
             r * (1 + sum over k of a_k * cos(k * theta + phase_k)), with a
             few gentle lobes (k = 2 to 6). The generator borrowed real
             outlines from plate photos; this page has no photos, so the
             lobes are random.
     darkness  optical density (OD) rises from 0 at the edge to a plateau A
             inside: OD = A * (1 - exp(-depth / w)), where depth is the
             distance in from the edge. The margin width w is 18% of the
             radius, the generator's fitted value. Larger colonies are
             darker. The plateau values here are set by eye.

   The model grows each colony alone, so the layout only keeps colonies
   from overlapping; it says nothing about how neighbors would compete. */

import { makeRng } from '../../engine/model/random.js';

const DISH_MM = 90, RIM_MM = 3, FOUNDERS_PLATED = 150, MODEL_FOUNDERS = 1000;

function samplePlate(radiiUm, seed) {
  const rng = makeRng(seed);

  // Sample the colonies that FOUNDERS_PLATED founders would have made.
  const order = radiiUm.map((r, i) => [rng.uniform(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const n = Math.round(radiiUm.length * FOUNDERS_PLATED / MODEL_FOUNDERS);
  const chosen = order.slice(0, n).map(i => radiiUm[i] / 1000).sort((a, b) => b - a);   // mm, largest first

  // Place the largest first. Each colony takes the first spot, of up to 120
  // tries, that keeps a small gap to every placed colony; failing that, the
  // try with the least overlap.
  const placed = [], reach = DISH_MM / 2 - RIM_MM;
  chosen.forEach(r => {
    let best = null;
    for (let t = 0; t < 120; t++) {
      const rho = Math.sqrt(rng.uniform()) * (reach - 1.15 * r), th = 2 * Math.PI * rng.uniform();
      const x = rho * Math.cos(th), y = rho * Math.sin(th);
      let overlap = 0;
      placed.forEach(c => { overlap = Math.max(overlap, 1.15 * (r + c.r) + 0.1 - Math.hypot(x - c.x, y - c.y)); });
      if (!best || overlap < best.overlap) best = { x: x, y: y, overlap: overlap };
      if (overlap <= 0) break;
    }
    const lobes = [];
    for (let k = 2; k <= 6; k++) lobes.push({ k: k, a: 0.045 / k * rng.normal(), phase: 2 * Math.PI * rng.uniform() });
    const w = Math.min(0.5, 0.18 * Math.exp(0.35 * rng.normal())) * r;
    const A = Math.max(0.2, Math.min(1.3, (0.45 + 0.35 * r) * Math.exp(0.12 * rng.normal())));
    placed.push({ x: best.x, y: best.y, r: r, lobes: lobes, w: w, A: A, grain: Math.floor(rng.uniform() * 1e9) });
  });
  return { dishMm: DISH_MM, rimMm: RIM_MM, foundersPlated: FOUNDERS_PLATED, colonies: placed };
}

export { samplePlate, FOUNDERS_PLATED, MODEL_FOUNDERS };
