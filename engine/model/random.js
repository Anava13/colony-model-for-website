/* Engine model: random numbers.
   makeRng returns a seeded generator (xoshiro128**, seeded through
   splitmix32) with uniform, normal, gamma, beta and binomial draws.
   A seed always gives the same sequence, so every run is repeatable. */

/* ---------------- Random numbers ---------------- */

function makeRng(seed) {
  // xoshiro128** seeded through splitmix32
  let s = (seed >>> 0) || 1;
  function splitmix() {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  }
  const st = [splitmix(), splitmix(), splitmix(), splitmix()];
  function next() {
    const result = Math.imul(rotl(Math.imul(st[1], 5) >>> 0, 7), 9) >>> 0;
    const t = (st[1] << 9) >>> 0;
    st[2] ^= st[0]; st[3] ^= st[1]; st[1] ^= st[2]; st[0] ^= st[3];
    st[2] ^= t; st[3] = rotl(st[3], 11);
    return result;
  }
  function rotl(x, k) { return ((x << k) | (x >>> (32 - k))) >>> 0; }
  const rng = {
    uniform() { return (next() + 0.5) / 4294967296; },
    normal() {
      if (rng._spare !== null) { const v = rng._spare; rng._spare = null; return v; }
      let u, v, r;
      do { u = 2 * rng.uniform() - 1; v = 2 * rng.uniform() - 1; r = u * u + v * v; } while (r >= 1 || r === 0);
      const f = Math.sqrt(-2 * Math.log(r) / r);
      rng._spare = v * f;
      return u * f;
    },
    gamma(a) {
      // Marsaglia and Tsang
      if (a < 1) { return rng.gamma(a + 1) * Math.pow(rng.uniform(), 1 / a); }
      const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
      for (;;) {
        let x, v;
        do { x = rng.normal(); v = 1 + c * x; } while (v <= 0);
        v = v * v * v;
        const u = rng.uniform();
        if (u < 1 - 0.0331 * x * x * x * x) return d * v;
        if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
      }
    },
    beta(a, b) { const x = rng.gamma(a); const y = rng.gamma(b); return x / (x + y); },
    binomial(n, p) {
      if (n <= 0 || p <= 0) return 0;
      if (p >= 1) return n;
      if (n < 64) { let k = 0; for (let i = 0; i < n; i++) if (rng.uniform() < p) k++; return k; }
      // inversion from the mode outward is slow for large n; use the waiting-time method on the smaller tail
      const q = p <= 0.5 ? p : 1 - p;
      let k = 0, sum = 0;
      const logq = Math.log(1 - q);
      for (;;) {
        sum += Math.floor(Math.log(rng.uniform()) / logq) + 1;
        if (sum > n) break;
        k++;
      }
      return p <= 0.5 ? k : n - k;
    },
    _spare: null
  };
  return rng;
}

export { makeRng };
