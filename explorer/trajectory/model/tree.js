/* Explorer trajectory model: the trajectory tree (flat segments, ramps,
   branch events), its layout along the rounds, and compiling it into a
   colony-set description the engine runs. */

import { makeUniversal } from '../../../engine/index.js';
import { clamp, POOL_PALETTE, CONTROL_COLOR } from '../../../shared/model/format.js';

/* ================= Trajectory tree ================= */

function F(phi, eps, dur) { return { type: 'flat', phi: phi, phiStart: phi, phiEnd: phi, eps: eps, dur: dur }; }
function R(a, b, eps, dur) { return { type: 'ramp', phi: a, phiStart: a, phiEnd: b, eps: eps, dur: dur }; }
function chain(segments, branch) { return { segments: segments, branch: branch || null }; }
function branchNode(mode, outputs) { return { mode: mode, outputs: outputs.map(o => ({ label: o[0], p: o[1], chain: o[2] })) }; }
function simpleBranch(base, post, round, p, mode) {
  return chain([F(base, 0, round - 1)], branchNode(mode || 'per_colony', [
    ['continues', +(1 - p).toFixed(4), chain([F(base, 0, 41 - round)])],
    ['branch', p, chain([F(post, 0, 41 - round)])]]));
}
function cloneTree(t) { return JSON.parse(JSON.stringify(t)); }

/* ================= Compile tree to an engine cell ================= */

// The tree is a root chain of flat and ramp
// segments that can end in a branch, whose outputs carry their own
// chains, plus branches anchored on the arrested pool (state.arrested).

const ARRESTED_Y = -0.05;
const ARRESTED = { kind: 'arrested' };   // selection sentinel for the arrested pool line

function segDur(s) { return Math.max(1, Math.round(s.dur)); }
function segEndPhi(s) { return s.type === 'flat' ? s.phi : s.phiEnd; }

function layoutTree(tree, arrested, v) {
  // Assign start rounds, resolve linked ramps, enumerate root-to-leaf
  // paths, and collect branches. Each segment and branch records the
  // chain that holds it, so drags and the branch-round control can edit
  // the right segment.
  const paths = [], branches = [];
  let counter = 0;
  function walk(ch, start, segAcc, choices, upPhi, parentSeg) {
    let r = start, last = upPhi;
    const segs = segAcc.slice();
    ch.segments.forEach((s, i) => {
      s._hasUp = last !== null;
      if (s.type === 'ramp' && s.linked && last !== null) s.phiStart = last;
      s._start = r; s._chain = ch; s._index = i;
      segs.push({ seg: s, start: r });
      r += segDur(s); last = segEndPhi(s);
    });
    ch._end = r - 1;
    const lastSeg = ch.segments.length ? ch.segments[ch.segments.length - 1] : parentSeg;
    if (ch.branch) {
      const b = ch.branch;
      b._id = counter++; b._round = r; b._arrested = false; b._fromPhi = last; b._chain = ch; b._parentSeg = lastSeg;
      branches.push(b);
      b.outputs.forEach((out, k) => walk(out.chain, r, segs, choices.concat([{ b: b._id, k: k, arrested: false }]), last, lastSeg));
    } else {
      paths.push({ segs: segs, choices: choices, end: r - 1 });
    }
  }
  walk(tree, 1, [], [], null, null);
  (arrested || []).forEach(ab => {
    ab._id = counter++; ab._round = clamp(Math.round(ab.anchor), 1, v); ab._arrested = true; ab._fromPhi = ARRESTED_Y;
    branches.push(ab);
    ab.outputs.forEach((out, k) => walk(out.chain, ab._round, [], [{ b: ab._id, k: k, arrested: true }], null, null));
  });
  return { paths, branches };
}

function clampDurations(tree, arrested, v) {
  // Shorten any segment that would run past the last round.
  for (let pass = 0; pass < 20; pass++) {
    const lay = layoutTree(tree, arrested, v);
    let changed = false;
    lay.paths.forEach(p => p.segs.forEach(({ seg, start }) => {
      const maxDur = Math.max(1, v - start + 1);
      if (segDur(seg) > maxDur) { seg.dur = maxDur; changed = true; }
    }));
    if (!changed) break;
  }
}

function compileTree(tree, arrested, u) {
  const v = u.v, lay = layoutTree(tree, arrested, v);
  const isRootPath = (p) => p.choices.every(c => c.k === 0 && !c.arrested);
  const pools = lay.paths.map((p, i) => {
    const pt = new Array(v).fill(0), et = new Array(v).fill(0);
    let lastPhi = 0;
    for (const { seg, start } of p.segs) {
      const sr = start, er = Math.min(start + segDur(seg) - 1, v);
      if (sr > v) continue;
      const len = er - sr + 1;
      for (let r = sr; r <= er; r++) {
        const idx = r - sr;
        pt[r - 1] = seg.type === 'flat' ? seg.phi : (len === 1 ? seg.phiStart : seg.phiStart + (seg.phiEnd - seg.phiStart) * idx / (len - 1));
        et[r - 1] = seg.eps;
      }
      lastPhi = segEndPhi(seg);
    }
    if (p.end < v) for (let r = Math.max(p.end + 1, 1); r <= v; r++) pt[r - 1] = lastPhi;
    const root = isRootPath(p);
    const tag = p.choices.filter(c => c.k > 0 || c.arrested).map(c => (c.arrested ? 'A' : '') + (c.b + 1) + '.' + (c.k + 1)).join(' / ');
    return { p_traj: pt, eps_traj: et, label: root ? 'Baseline' : 'Branch ' + tag, color: POOL_PALETTE[i % POOL_PALETTE.length], initial_S: root ? 1 : 0 };
  });
  const rootIdx = Math.max(0, lay.paths.findIndex(isRootPath));
  const firstPath = (b, k) => lay.paths.findIndex(p => p.choices.some(c => c.b === b && c.k === k));
  const events = [];
  for (const b of lay.branches) {
    // Output 1 of a dividing branch continues
    // the source pool; every output of an arrested-pool branch draws from
    // arrested cells of the root pool. Probabilities become conditional on
    // the outputs before them.
    const src = b._arrested ? rootIdx : firstPath(b._id, 0);
    let cumulative = 0;
    for (let k = b._arrested ? 0 : 1; k < b.outputs.length; k++) {
      const dst = firstPath(b._id, k);
      if (dst < 0 || src < 0) continue;
      const raw = +b.outputs[k].p, remaining = 1 - cumulative;
      const condP = remaining <= 0 ? 0 : raw / remaining;
      cumulative += raw;
      events.push({ source_pool: src, source_compartment: b._arrested ? 'arrested' : 'dividing', target_pool: dst,
        mode: b.mode, probability: clamp(condP, 0, 1), eligible_rounds: [b._round] });
    }
  }
  return { universal: makeUniversal(u.n, u.v, u.det), pools: pools, branch_events: events, _layout: lay };
}

function controlCell(u) {
  return { universal: makeUniversal(u.n, u.v, u.det),
    pools: [{ p_traj: new Array(u.v).fill(0.75), eps_traj: new Array(u.v).fill(0), label: 'Flat control', color: CONTROL_COLOR, initial_S: 1 }],
    branch_events: [] };
}

function poolStartRounds(cell) {
  const sr = cell.pools.map(p => (p.initial_S > 0 ? 1 : NaN));
  for (const ev of cell.branch_events) { const r = ev.eligible_rounds[0]; if (!(sr[ev.target_pool] <= r)) sr[ev.target_pool] = r; }
  return sr;
}

function segPhiAt(seg, r) {
  const n = segDur(seg), i = r - seg._start;
  return seg.type === 'flat' ? seg.phi : (n === 1 ? seg.phiStart : seg.phiStart + (seg.phiEnd - seg.phiStart) * i / (n - 1));
}

export { F, R, chain, branchNode, simpleBranch, cloneTree, ARRESTED_Y, ARRESTED, segDur, segEndPhi, layoutTree, clampDurations, compileTree, controlCell, poolStartRounds, segPhiAt };
