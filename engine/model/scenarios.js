/* Engine model: grid scenarios behind the grid presets. */

import { makeUniversal, buildPool, buildBranchEvent, BASE_COLOR, BRANCH_COLOR } from './cells.js';

/* ---------------- Grid scenario builders ---------------- */

function constArr(v, val) { return new Array(v).fill(val); }

function singlePoolCell(u, pTraj, epsTraj) {
  return { universal: u, pools: [buildPool(pTraj, epsTraj || constArr(u.v, 0), 'Base', BASE_COLOR, 1)], branch_events: [] };
}

function branchCell(u, pBase, pPost, eventRound, pEvent, mode) {
  return {
    universal: u,
    pools: [buildPool(constArr(u.v, pBase), constArr(u.v, 0), 'Base', BASE_COLOR, 1),
            buildPool(constArr(u.v, pPost), constArr(u.v, 0), 'Branch lineage', BRANCH_COLOR, 0)],
    branch_events: [buildBranchEvent(0, 'dividing', 1, mode || 'per_colony', pEvent, [eventRound])]
  };
}

function linearTraj(v, from, to) { const p = []; for (let r = 1; r <= v; r++) p.push(from + (to - from) * (r - 1) / (v - 1)); return p; }
function stepTraj(v, first, second) { const h = Math.floor(v / 2); const p = []; for (let r = 1; r <= v; r++) p.push(r <= h ? first : second); return p; }
function windowTraj(v, base, val, a, b) { const p = constArr(v, base); for (let r = a; r <= b; r++) p[r - 1] = val; return p; }
function geoMean(p) { let s = 0; for (const x of p) s += Math.log(x); return Math.exp(s / p.length); }
function fmt(x, d) { return x.toFixed(d); }

function buildGridScenario(name) {
  const v = 40, u = makeUniversal(1000, v, 50), base = 0.75;
  const grid = { name: name, ordinal: [], nominal: [], cells: [] };
  function put(o, nmIdx, cell) { if (!grid.cells[o]) grid.cells[o] = []; grid.cells[o][nmIdx] = cell; }

  if (name === 'LibraryDiagnostic') {
    grid.nominal = ['FlatControl', 'LinearDecline', 'StepDecline', 'Bottleneck', 'EarlyBranch', 'LateBranch'];
    for (let level = 0; level <= 14; level++) {
      grid.ordinal.push('level ' + level);
      const o = level, d = 0.005 * level;
      put(o, 0, singlePoolCell(u, constArr(v, base), constArr(v, 0.01 * level)));
      put(o, 1, singlePoolCell(u, linearTraj(v, base + d, base - d)));
      put(o, 2, singlePoolCell(u, stepTraj(v, base + d, base - d)));
      put(o, 3, singlePoolCell(u, windowTraj(v, base, Math.max(base - 0.06 * level, 0.01), 16, 20)));
      put(o, 4, branchCell(u, base, base + 0.01 * level, 5, 0.40));
      put(o, 5, branchCell(u, base, base + 0.01 * level, 35, 0.40));
    }
  } else if (name === 'LevelSubsetWithControl') {
    grid.nominal = ['FlatControl', 'LinearDecline', 'StepDecline', 'Bottleneck', 'EarlyBranchUp', 'LateBranchUp',
                    'LinearIncline', 'StepIncline', 'Boost', 'EarlyBranchDn', 'LateBranchDn'];
    [14, 7].forEach((level, o) => {
      grid.ordinal.push('level ' + level);
      const d = 0.005 * level, bn = level === 14 ? 7 : level === 7 ? 14 : level;
      put(o, 0, singlePoolCell(u, constArr(v, base), constArr(v, 0.01 * level)));
      put(o, 1, singlePoolCell(u, linearTraj(v, base + d, base - d)));
      put(o, 2, singlePoolCell(u, stepTraj(v, base + d, base - d)));
      put(o, 3, singlePoolCell(u, windowTraj(v, base, Math.max(base - 0.06 * bn, 0.01), 16, 20)));
      put(o, 4, branchCell(u, base, base + 0.01 * level, 5, 0.40));
      put(o, 5, branchCell(u, base, base + 0.01 * level, 35, 0.40));
      put(o, 6, singlePoolCell(u, linearTraj(v, base - d, base + d)));
      put(o, 7, singlePoolCell(u, stepTraj(v, base - d, base + d)));
      put(o, 8, singlePoolCell(u, windowTraj(v, base, Math.min(base + 0.06 * level, 0.99), 16, 20)));
      put(o, 9, branchCell(u, base, base - 0.01 * level, 5, 0.40));
      put(o, 10, branchCell(u, base, base - 0.01 * level, 35, 0.40));
    });
  } else if (name === 'ReversedDirection') {
    grid.nominal = ['LinearIncline', 'LinIncline_Flat', 'StepIncline', 'StepIncline_Flat', 'Boost', 'Boost_Flat',
                    'EarlyBranchDn', 'EarlyBranchDn_Flat', 'LateBranchDn', 'LateBranchDn_Flat'];
    [7, 14].forEach((level, o) => {
      grid.ordinal.push('level ' + level);
      const d = 0.005 * level;
      const trajs = [linearTraj(v, base - d, base + d), stepTraj(v, base - d, base + d),
                     windowTraj(v, base, Math.min(base + 0.06 * level, 0.99), 16, 20)];
      trajs.forEach((p, i) => { put(o, 2 * i, singlePoolCell(u, p)); put(o, 2 * i + 1, singlePoolCell(u, constArr(v, geoMean(p)))); });
      [5, 35].forEach((er, i) => {
        const post = base - 0.01 * level;
        const eff = []; for (let r = 1; r <= v; r++) eff.push(r >= er ? 0.4 * post + 0.6 * base : base);
        put(o, 6 + 2 * i, branchCell(u, base, post, er, 0.40));
        put(o, 7 + 2 * i, singlePoolCell(u, constArr(v, geoMean(eff))));
      });
    });
  } else if (name === 'BimodalityIsolation') {
    grid.nominal = ['BranchUp', 'BranchDown', 'StepUp', 'StepDown', 'DelayBranch', 'LowProb', 'HighProb'];
    grid.ordinal = [''];
    const stepAt = (post) => { const p = constArr(v, base); for (let r = 4; r <= v; r++) p[r - 1] = post; return p; };
    put(0, 0, branchCell(u, base, 0.85, 4, 0.40));
    put(0, 1, branchCell(u, base, 0.65, 4, 0.40));
    put(0, 2, singlePoolCell(u, stepAt(0.85)));
    put(0, 3, singlePoolCell(u, stepAt(0.65)));
    put(0, 4, branchCell(u, base, 0.85, 8, 0.40));
    put(0, 5, branchCell(u, base, 0.85, 4, 0.20));
    put(0, 6, branchCell(u, base, 0.85, 4, 0.60));
  } else if (name === 'BranchModeComparison') {
    grid.nominal = ['PerColony', 'PerCell'];
    [0.001, 0.005, 0.01, 0.05, 0.10, 0.20, 0.40].forEach((p, o) => {
      grid.ordinal.push('p = ' + p);
      put(o, 0, branchCell(u, base, 0.85, 5, p, 'per_colony'));
      put(o, 1, branchCell(u, base, 0.85, 5, p, 'per_cell'));
    });
  } else if (name === 'BranchModeVariation') {
    grid.nominal = ['BranchConditions'];
    const rows = [['A: control', base, 0.85, 0.4, 'per_colony'], ['B: smaller gap', base, 0.80, 0.4, 'per_colony'],
                  ['C: swapped direction', 0.85, 0.75, 0.4, 'per_colony'], ['D: p = 0.60', base, 0.85, 0.6, 'per_colony'],
                  ['E: p = 0.20', base, 0.85, 0.2, 'per_colony'], ['F: per cell', base, 0.85, 0.4, 'per_cell']];
    rows.forEach((r, o) => { grid.ordinal.push(r[0]); put(o, 0, branchCell(u, r[1], r[2], 5, r[3], r[4])); });
  } else if (name === 'BranchingProbe1') {
    const gaps = [0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.10, 0.11, 0.13, 0.15, 0.20];
    const ps = [0.05, 0.10, 0.20, 0.30, 0.40, 0.50, 0.60, 0.70, 0.80];
    grid.nominal = ps.map(p => 'p = ' + fmt(p, 2));
    gaps.forEach((g, o) => { grid.ordinal.push('gap = ' + fmt(g, 2)); ps.forEach((p, n) => put(o, n, branchCell(u, base, base + g, 5, p))); });
  } else if (name === 'BranchingProbe2') {
    const bases = [0.65, 0.70, 0.75, 0.80, 0.85, 0.90];
    const ps = [0.05, 0.10, 0.20, 0.30, 0.40, 0.50, 0.60, 0.70, 0.80];
    grid.nominal = ps.map(p => 'p = ' + fmt(p, 2));
    bases.forEach((b, o) => { grid.ordinal.push('base = ' + fmt(b, 2)); ps.forEach((p, n) => put(o, n, branchCell(u, b, b + 0.10, 5, p))); });
  } else if (name === 'BranchingProbe3') {
    const rounds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    grid.nominal = rounds.map(r => 'round ' + r);
    for (let i = 0; i < 24; i++) {
      const g = Math.round((0.02 + 0.01 * i) * 100) / 100;
      grid.ordinal.push('gap = ' + fmt(g, 2));
      rounds.forEach((r, n) => put(i, n, branchCell(u, base, base + g, r, 0.40)));
    }
  } else if (name === 'BranchingProbe4') {
    const bases = []; for (let i = 0; i <= 12; i++) bases.push(Math.round((0.600 + 0.025 * i) * 1000) / 1000);
    grid.nominal = bases.map(b => 'base = ' + fmt(b, 3));
    for (let i = 0; i < 24; i++) {
      const g = Math.round((0.02 + 0.01 * i) * 100) / 100;
      grid.ordinal.push('gap = ' + fmt(g, 2));
      bases.forEach((b, n) => put(i, n, branchCell(u, b, Math.min(b + g, 1.0), 5, 0.40)));
    }
  } else if (name === 'FlatQuadrants') {
    const uq = makeUniversal(1000, v, 50);
    grid.nominal = ['High phi, low eps', 'High phi, high eps', 'Low phi, high eps', 'Low phi, low eps'];
    grid.ordinal = ['flat'];
    [[0.75, 0.02], [0.75, 0.15], [0.65, 0.15], [0.65, 0.02]].forEach((c, n) =>
      put(0, n, singlePoolCell(uq, constArr(v, c[0]), constArr(v, c[1]))));
  } else {
    throw new Error('Unknown grid scenario ' + name);
  }
  return grid;
}

export { buildGridScenario, constArr, singlePoolCell, branchCell };
