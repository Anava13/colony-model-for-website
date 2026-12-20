/* Engine model: mixture fitting.
   fitGMM1D fits a one-dimensional Gaussian mixture by expectation
   maximization. fitMixture chooses the component number by BIC across
   repeated sweeps and gives each component a normal or lognormal form.
   fitMixtures runs the chosen methods and keeps the lowest AIC. */

import { mean } from './statistics.js';

/* ---------------- Gaussian mixture fitting by EM ---------------- */

function fitGMM1D(rng, x, k, replicates, reg, maxIter, tol) {
  const n = x.length;
  const m0 = mean(x); let v0 = 0; for (const xi of x) v0 += (xi - m0) * (xi - m0); v0 /= (n - 1);
  let best = null;
  const resp = new Float64Array(n * k);
  for (let rep = 0; rep < replicates; rep++) {
    // k-means++ seeds; diagonal covariance from the data; uniform proportions
    const mu = [x[Math.floor(rng.uniform() * n)]];
    const d2 = new Float64Array(n);
    while (mu.length < k) {
      let tot = 0;
      for (let i = 0; i < n; i++) { let m = Infinity; for (const c of mu) m = Math.min(m, (x[i] - c) * (x[i] - c)); d2[i] = m; tot += m; }
      let r = rng.uniform() * tot, pick = n - 1;
      for (let i = 0; i < n; i++) { r -= d2[i]; if (r <= 0) { pick = i; break; } }
      mu.push(x[pick]);
    }
    const s2 = new Array(k).fill(v0 + reg), w = new Array(k).fill(1 / k);
    let ll = -Infinity, converged = false, failed = false;
    const cst = new Float64Array(k), inv = new Float64Array(k);
    for (let it = 0; it < maxIter; it++) {
      // E step: responsibilities with the max log term subtracted
      for (let j = 0; j < k; j++) { cst[j] = Math.log(w[j]) - 0.5 * Math.log(2 * Math.PI * s2[j]); inv[j] = 0.5 / s2[j]; }
      let llNew = 0;
      for (let i = 0; i < n; i++) {
        const xi = x[i], o = i * k;
        let mx = -Infinity;
        for (let j = 0; j < k; j++) { const z = xi - mu[j]; const lp = cst[j] - z * z * inv[j]; resp[o + j] = lp; if (lp > mx) mx = lp; }
        let sum = 0;
        for (let j = 0; j < k; j++) { const e = Math.exp(resp[o + j] - mx); resp[o + j] = e; sum += e; }
        const is = 1 / sum;
        for (let j = 0; j < k; j++) resp[o + j] *= is;
        llNew += mx + Math.log(sum);
      }
      // M step: one pass accumulates weight, first and second moments
      const nkA = new Float64Array(k), sxA = new Float64Array(k), sxxA = new Float64Array(k);
      for (let i = 0; i < n; i++) {
        const xi = x[i], o = i * k;
        for (let j = 0; j < k; j++) { const r = resp[o + j]; nkA[j] += r; sxA[j] += r * xi; sxxA[j] += r * xi * xi; }
      }
      for (let j = 0; j < k; j++) {
        const nk = nkA[j];
        if (!(nk > 1e-8)) { failed = true; break; }
        const m = sxA[j] / nk;
        mu[j] = m; s2[j] = Math.max(sxxA[j] / nk - m * m, 0) + reg; w[j] = nk / n;
      }
      if (failed) break;
      if (Math.abs(llNew - ll) < tol) { ll = llNew; converged = true; break; }
      ll = llNew;
    }
    if (failed || !isFinite(ll)) continue;
    if (!best || ll > best.ll) best = { mu: mu.slice(), s2: s2.slice(), w: w.slice(), ll: ll, converged: converged };
  }
  if (!best) return null;
  const p = 3 * k - 1;
  best.k = k; best.aic = -2 * best.ll + 2 * p; best.bic = -2 * best.ll + p * Math.log(n);
  return best;
}

function fitMixture(rng, radii, maxK, sweeps, method) {
  // method 'LogNormal': Gaussian mixture on log radius; 'Gaussian': on radius
  const data = radii.filter(r => r > 0);
  if (data.length < 10) return null;
  const logScale = method !== 'Gaussian';
  const x = logScale ? Float64Array.from(data, Math.log) : Float64Array.from(data);
  const votes = new Array(maxK + 1).fill(0);
  const bestPerK = new Array(maxK + 1).fill(null);
  const bicSum = new Array(maxK + 1).fill(0), bicCount = new Array(maxK + 1).fill(0);
  for (let it = 0; it < sweeps; it++) {
    let itBest = Infinity, itK = 1;
    for (let k = 1; k <= maxK; k++) {
      const g = fitGMM1D(rng, x, k, 5, 1e-3, 1000, 1e-6);
      if (!g) continue;
      bicSum[k] += g.bic; bicCount[k]++;
      if (!bestPerK[k] || g.bic < bestPerK[k].bic) bestPerK[k] = g;
      if (g.bic < itBest) { itBest = g.bic; itK = k; }
    }
    if (isFinite(itBest)) votes[itK]++;
  }
  let modalK = 1, mv = 0;
  for (let k = 1; k <= maxK; k++) if (votes[k] > mv) { mv = votes[k]; modalK = k; }
  const fit = bestPerK[modalK];
  if (!fit) return null;
  // hard assignment and per-component normal versus lognormal choice by AIC
  const k = fit.k, assign = new Array(x.length);
  for (let i = 0; i < x.length; i++) {
    let bj = 0, bv = -Infinity;
    for (let j = 0; j < k; j++) {
      const z = x[i] - fit.mu[j];
      const lp = Math.log(fit.w[j]) - 0.5 * Math.log(fit.s2[j]) - 0.5 * z * z / fit.s2[j];
      if (lp > bv) { bv = lp; bj = j; }
    }
    assign[i] = bj;
  }
  const comps = [];
  for (let j = 0; j < k; j++) {
    const members = data.filter((_, i) => assign[i] === j);
    comps.push({
      median_radius: logScale ? Math.exp(fit.mu[j]) : fit.mu[j], weight: fit.w[j],
      mu: fit.mu[j], sigma: Math.sqrt(fit.s2[j]), scale: logScale ? 'log' : 'linear',
      n_assigned: members.length, form: componentForm(members)
    });
  }
  comps.sort((a, b) => a.median_radius - b.median_radius);
  const bicScores = [];
  for (let kk = 1; kk <= maxK; kk++) bicScores.push(bicCount[kk] ? bicSum[kk] / bicCount[kk] : NaN);
  // AIC on the radius scale. A fit on log radius gains the Jacobian term
  // 2 * sum(log r), so LogNormal and Gaussian fits compare on the same data.
  let sumLog = 0; for (const d of data) sumLog += Math.log(d);
  const aicRadius = logScale ? fit.aic + 2 * sumLog : fit.aic;
  return { method: logScale ? 'LogNormal' : 'Gaussian', k: k, components: comps, bic: fit.bic, aic: fit.aic, aic_radius: aicRadius, votes: votes.slice(1), bic_scores: bicScores };
}

function componentForm(v) {
  if (v.length < 10) return 'n<10';
  const n = v.length, m = mean(v); let s2 = 0; for (const a of v) s2 += (a - m) * (a - m); s2 /= n;
  const llN = -0.5 * n * (Math.log(2 * Math.PI * s2) + 1);
  const lv = v.map(Math.log), ml = mean(lv); let sl = 0; for (const a of lv) sl += (a - ml) * (a - ml); sl /= n;
  let sumLog = 0; for (const a of lv) sumLog += a;
  const llL = -0.5 * n * (Math.log(2 * Math.PI * sl) + 1) - sumLog;
  return (4 - 2 * llL) < (4 - 2 * llN) ? 'LogNormal' : 'Normal';
}

function fitMixtures(rng, radii, sweeps, methods) {
  const fits = methods.map(m => fitMixture(rng, radii, 5, sweeps, m)).filter(Boolean);
  fits.sort((a, b) => a.aic_radius - b.aic_radius);
  return { mixture: fits[0] || null, alternatives: fits.slice(1).map(f => ({ method: f.method, k: f.k, aic_radius: f.aic_radius })) };
}

export { fitGMM1D, fitMixture, componentForm, fitMixtures };
