/* Engine model: summary statistics on arrays of numbers. */

/* ---------------- Statistics helpers ---------------- */

function sortedCopy(a) { return Float64Array.from(a).sort(); }
function quantile(sorted, q) {
  // Percentiles by linear interpolation on (i - 0.5)/n
  const n = sorted.length; if (n === 0) return NaN; if (n === 1) return sorted[0];
  const pos = q * n - 0.5;
  if (pos <= 0) return sorted[0];
  if (pos >= n - 1) return sorted[n - 1];
  const lo = Math.floor(pos), f = pos - lo;
  return sorted[lo] + f * (sorted[lo + 1] - sorted[lo]);
}
function iqr(a) { const s = sortedCopy(a); return quantile(s, 0.75) - quantile(s, 0.25); }
function mean(a) { let s = 0; for (const x of a) s += x; return s / a.length; }
function std(a) { const m = mean(a); let s = 0; for (const x of a) s += (x - m) * (x - m); return Math.sqrt(s / (a.length - 1)); }
function median(a) { return quantile(sortedCopy(a), 0.5); }
function skewness(a) {
  const n = a.length, m = mean(a); let m2 = 0, m3 = 0;
  for (const x of a) { const d = x - m; m2 += d * d; m3 += d * d * d; }
  m2 /= n; m3 /= n; return m2 > 0 ? m3 / Math.pow(m2, 1.5) : NaN;
}

export { sortedCopy, quantile, iqr, mean, std, median, skewness };
