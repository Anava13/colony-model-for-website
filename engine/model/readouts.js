/* Engine model: readouts of one colony set.
   detectModes counts the peaks of a radius density (Freedman-Diaconis
   bandwidth, at least 25 um, 5 percent prominence). logHistogram and
   logKDE give the log-radius histogram and density the views draw. */

import { iqr, std } from './statistics.js';

/* ---------------- Mode detection (detectModes) ---------------- */

function detectModes(data) {
  if (data.length < 10) return { n_modes: 0, peaks: [], sufficient: false };
  const nPts = 200, xmax = Math.max(...data) * 1.1;
  let bw = 2 * iqr(data) / Math.cbrt(data.length);
  bw = Math.max(bw, 25);
  const x = new Array(nPts), y = new Array(nPts).fill(0);
  for (let i = 0; i < nPts; i++) x[i] = xmax * i / (nPts - 1);
  const norm = 1 / (data.length * bw * Math.sqrt(2 * Math.PI));
  for (const d of data) for (let i = 0; i < nPts; i++) { const z = (x[i] - d) / bw; y[i] += Math.exp(-0.5 * z * z); }
  for (let i = 0; i < nPts; i++) y[i] *= norm;
  const ymax = Math.max(...y), thr = 0.05 * ymax;
  const peaks = [];
  for (let i = 1; i < nPts - 1; i++) {
    if (!(y[i] > y[i - 1])) continue;
    let j = i; while (j < nPts - 1 && y[j + 1] === y[i]) j++;
    if (j >= nPts - 1 || !(y[i] > y[j + 1])) continue;
    let lmin = y[i]; let k = i - 1;
    while (k >= 0 && y[k] <= y[i]) { lmin = Math.min(lmin, y[k]); k--; }
    let rmin = y[i]; k = j + 1;
    while (k < nPts && y[k] <= y[i]) { rmin = Math.min(rmin, y[k]); k++; }
    const prom = y[i] - Math.max(lmin, rmin);
    if (prom >= thr) peaks.push({ x: x[i], height: y[i], prominence: prom });
    i = j;
  }
  return { n_modes: peaks.length, peaks: peaks, bandwidth: bw, sufficient: true };
}

/* ---------------- Viewer data (computeLogHistogram, computeLogKDE) ---------------- */

function logHistogram(radii, edges) {
  const n = radii.length;
  if (n < 2) return null;
  const lr = radii.map(Math.log);
  if (!edges) {
    const lo = Math.min(...lr), hi = Math.max(...lr), range = hi - lo, q = iqr(lr);
    let nb = 10;
    if (q > 0 && range > 0) nb = Math.ceil(range / (2 * q / Math.cbrt(n)));
    nb = Math.min(100, Math.max(10, nb));
    edges = []; for (let i = 0; i <= nb; i++) edges.push(lo - 0.1 + (hi - lo + 0.2) * i / nb);
  }
  const counts = new Array(edges.length - 1).fill(0);
  for (const v of lr) {
    let b = -1;
    for (let i = 0; i < edges.length - 1; i++) {
      if (v >= edges[i] && (v < edges[i + 1] || (i === edges.length - 2 && v <= edges[i + 1]))) { b = i; break; }
    }
    if (b >= 0) counts[b]++;
  }
  return { edges: edges, counts: counts, width: edges[1] - edges[0] };
}

function logKDE(radii, xLo, xHi) {
  const n = radii.length;
  if (n < 2) return null;
  const lr = radii.map(Math.log);
  const sd = std(lr), q = iqr(lr);
  let spread = q > 0 ? Math.min(sd, q / 1.34) : sd;
  if (!(spread > 0)) spread = 0.1;
  const h = 0.9 * (0.9 * spread * Math.pow(n, -0.2));
  if (xLo === undefined) { xLo = Math.min(...lr) - 3 * h; xHi = Math.max(...lr) + 3 * h; }
  const m = 300, x = [], y = new Array(m).fill(0), norm = 1 / (n * h * Math.sqrt(2 * Math.PI));
  for (let i = 0; i < m; i++) x.push(xLo + (xHi - xLo) * i / (m - 1));
  for (const v of lr) for (let i = 0; i < m; i++) { const z = (x[i] - v) / h; y[i] += Math.exp(-0.5 * z * z); }
  for (let i = 0; i < m; i++) y[i] *= norm;
  return { x: x, y: y, h: h };
}

export { detectModes, logHistogram, logKDE };
