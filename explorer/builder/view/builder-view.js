/* Explorer builder view: the editor rows for segments and branches, the
   arrested-pool box, and the editable trajectory preview. */

import { setBranchRound, edited, selectNode, beginDrag } from '../controller/builder-controller.js';
import { readUniversal } from '../../settings/controller/settings-controller.js';
import { state } from '../../state/model/state.js';
import { F, R, chain, branchNode, ARRESTED_Y, ARRESTED, segDur, segEndPhi, layoutTree, compileTree, segPhiAt } from '../../trajectory/model/tree.js';
import { sigmoidPoints, drawTrajectory, MODE_NAME } from '../../trajectory/view/trajectory-view.js';
import { clamp } from '../../../shared/model/format.js';
import { $, el, svg, onPhone } from '../../../shared/view/dom.js';
import { pathD } from '../../../shared/view/plot.js';

/* ================= Builder UI ================= */

function numInput(value, attrs, onChange) {
  const i = el('input', Object.assign({ type: 'number', value: value, class: 'num' }, attrs || {}));
  i.addEventListener('change', () => { const v = parseFloat(i.value); if (Number.isFinite(v)) onChange(v); else i.value = value; });
  return i;
}
const field = (label, input) => el('label', { class: 'field' }, [el('span', { text: label }), input]);

function renderBuilder() {
  state.lastV = readUniversal().v;
  const host = $('#tree');
  host.innerHTML = '';
  layoutTree(state.tree, state.arrested, readUniversal().v);
  host.appendChild(renderChain(state.tree, true));
  host.appendChild(renderArrested());
  renderBuilderPreview();
}

function renderChain(ch, isRoot) {
  const box = el('div', { class: isRoot ? 'chain root' : 'chain' });
  ch.segments.forEach((s, idx) => box.appendChild(renderSegment(ch, s, idx, isRoot)));
  const actions = el('div', { class: 'chain-actions' });
  if (!ch.branch) {
    const last = ch.segments[ch.segments.length - 1];
    const lastPhi = last ? segEndPhi(last) : 0.75;
    actions.appendChild(el('button', { class: 'small', type: 'button', text: '+ Flat', onclick: () => { ch.segments.push(F(lastPhi, 0, 10)); edited(); } }));
    actions.appendChild(el('button', { class: 'small', type: 'button', text: '+ Ramp', onclick: () => { const r = R(lastPhi, +Math.max(lastPhi - 0.2, 0.05).toFixed(2), 0, 10); r.linked = !!last; ch.segments.push(r); edited(); } }));
    if (ch.segments.length) actions.appendChild(el('button', { class: 'small', type: 'button', text: '+ Branch', onclick: () => {
      ch.branch = branchNode('per_colony', [['continues', 0.5, chain([F(lastPhi, 0, 10)])], ['branch', 0.5, chain([F(Math.min(lastPhi + 0.1, 1), 0, 10)])]]); edited(); } }));
  }
  box.appendChild(actions);
  if (ch.branch) box.appendChild(renderBranch(ch));
  return box;
}

function renderSegment(ch, s, idx, isRoot) {
  const row = el('div', { class: state.sel === s ? 'seg selected' : 'seg' });
  s._row = row;
  row.addEventListener('mousedown', () => selectNode(s, false));
  row.addEventListener('focusin', () => selectNode(s, false));
  const type = el('select', { 'aria-label': 'Segment type' }, [el('option', { value: 'flat', text: 'Flat' }), el('option', { value: 'ramp', text: 'Ramp' })]);
  type.value = s.type;
  type.addEventListener('change', () => { s.type = type.value; if (s.type === 'ramp') { s.phiStart = s.phi; s.phiEnd = s.phi; } else { s.phi = s.phiStart; } edited(); });
  row.appendChild(type);
  if (s.type === 'flat') row.appendChild(field('phi', numInput(s.phi, { step: 0.01, min: 0, max: 1 }, v => { s.phi = clamp(v, 0, 1); edited(); })));
  else {
    const start = numInput(s.phiStart, { step: 0.01, min: 0, max: 1 }, v => { s.phiStart = clamp(v, 0, 1); edited(); });
    if (s.linked && s._hasUp) start.disabled = true;
    row.appendChild(field('phi start', start));
    row.appendChild(field('phi end', numInput(s.phiEnd, { step: 0.01, min: 0, max: 1 }, v => { s.phiEnd = clamp(v, 0, 1); edited(); })));
    if (s._hasUp) {
      const link = el('input', { type: 'checkbox' }); link.checked = !!s.linked;
      link.addEventListener('change', () => { s.linked = link.checked; edited(); });
      row.appendChild(el('label', { class: 'field', title: 'Start the ramp at the phi where the previous segment ends' }, [link, el('span', { text: 'link to previous' })]));
    }
  }
  row.appendChild(field('eps', numInput(s.eps, { step: 0.01, min: 0, max: 0.5 }, v => { s.eps = clamp(v, 0, 0.5); edited(); })));
  row.appendChild(field('rounds', numInput(s.dur, { step: 1, min: 1, max: 200 }, v => { s.dur = Math.max(1, Math.round(v)); edited(); })));
  const end = s._start + segDur(s) - 1;
  row.appendChild(el('span', { class: 'range', text: `r${s._start}–${end}` }));
  const canRemove = ch.segments.length > 1;
  row.appendChild(el('button', { class: 'icon', type: 'button', title: 'Remove segment', 'aria-label': 'Remove segment', disabled: canRemove ? null : 'disabled',
    onclick: () => { ch.segments.splice(idx, 1); if (state.sel === s) state.sel = null; edited(); }, text: '×' }));
  return row;
}

function branchHead(b, onRemove, isArrested) {
  const head = el('div', { class: 'branch-head' });
  head.appendChild(el('strong', { text: isArrested ? 'Branch from the arrested pool' : 'Branch' }));
  const v = readUniversal().v;
  if (isArrested) {
    head.appendChild(field('anchor round', numInput(b.anchor, { step: 1, min: 1, max: v }, x => { b.anchor = clamp(Math.round(x), 1, v); edited(); })));
  } else {
    const rIn = numInput(b._round, { step: 1, min: 2, max: v }, x => { setBranchRound(b, x); edited(); });
    if (!b._parentSeg) rIn.disabled = true;
    head.appendChild(field('round', rIn));
  }
  const mode = el('select', { 'aria-label': 'Branch mode' }, [el('option', { value: 'per_colony', text: 'per colony' }), el('option', { value: 'per_cell', text: 'per cell' })]);
  mode.value = b.mode; mode.addEventListener('change', () => { b.mode = mode.value; edited(); });
  head.appendChild(field('mode', mode));
  const sum = b.outputs.reduce((a, o) => a + (+o.p), 0);
  if (isArrested) head.appendChild(el('span', { class: sum <= 1 + 1e-6 ? 'sum ok' : 'sum bad', text: `stays arrested ${(1 - sum).toFixed(2)}` }));
  else head.appendChild(el('span', { class: Math.abs(sum - 1) < 1e-6 ? 'sum ok' : 'sum bad', text: `sum ${sum.toFixed(2)}` }));
  head.appendChild(el('button', { class: 'small', type: 'button', text: '+ Output', onclick: () => {
    const last = b.outputs[b.outputs.length - 1].chain.segments[0];
    b.outputs.push({ label: 'output ' + (b.outputs.length + 1), p: 0, chain: chain([F(last ? segEndPhi(last) : 0.75, 0, last ? last.dur : 10)]) }); edited(); } }));
  head.appendChild(el('button', { class: 'small', type: 'button', text: 'Remove branch', onclick: () => { if (state.sel === b) state.sel = null; onRemove(); edited(); } }));
  head.addEventListener('mousedown', () => selectNode(b, false));
  head.addEventListener('focusin', () => selectNode(b, false));
  return head;
}

function renderOutputs(box, b, isArrested) {
  b.outputs.forEach((out, k) => {
    const ob = el('div', { class: 'output' });
    const oh = el('div', { class: 'output-head' });
    const cont = !isArrested && k === 0;
    oh.appendChild(el('span', { class: 'swatch', style: `background:${cont ? 'var(--ink-3)' : 'var(--gold)'}` }));
    oh.appendChild(el('span', { text: cont ? `${k + 1}: continues` : `${k + 1}: ${out.label}` }));
    oh.appendChild(field('probability', numInput(out.p, { step: 0.05, min: 0, max: 1 }, v => {
      out.p = clamp(v, 0, 1);
      if (!isArrested && b.outputs.length === 2) b.outputs[1 - k].p = +(1 - out.p).toFixed(4);
      edited(); })));
    const removable = isArrested ? b.outputs.length > 1 : (b.outputs.length > 2 && k > 0);
    if (removable) oh.appendChild(el('button', { class: 'icon', type: 'button', title: 'Remove output', 'aria-label': 'Remove output', text: '×', onclick: () => { b.outputs.splice(k, 1); edited(); } }));
    ob.appendChild(oh);
    ob.appendChild(renderChain(out.chain, false));
    box.appendChild(ob);
  });
}

function renderBranch(ch) {
  const b = ch.branch;
  const box = el('div', { class: state.sel === b ? 'branch selected' : 'branch' });
  b._row = box;
  box.appendChild(branchHead(b, () => { ch.branch = null; }, false));
  renderOutputs(box, b, false);
  return box;
}

function renderArrested() {
  // The arrested pool line at y = -0.05 can be selected, and
  // branches added there draw from the arrested cells of the baseline pool.
  const box = el('div', { class: state.sel === ARRESTED ? 'arrested-box selected' : 'arrested-box' });
  ARRESTED._row = box;
  const head = el('div', { class: 'branch-head' });
  head.appendChild(el('strong', { text: 'Arrested pool' }));
  head.appendChild(el('span', { class: 'hint', text: 'Cells of the baseline pool that failed to divide. A branch here moves some of them into a new pool that divides again.' }));
  head.appendChild(el('button', { class: 'small', type: 'button', text: '+ Branch from arrested pool', onclick: () => {
    const v = readUniversal().v, anchor = Math.min(10, v);
    state.arrested.push({ anchor: anchor, mode: 'per_colony', outputs: [{ label: 'rescued', p: 0.1, chain: chain([F(0.75, 0, v - anchor + 1)]) }] });
    edited(); } }));
  head.addEventListener('mousedown', () => selectNode(ARRESTED, false));
  box.appendChild(head);
  state.arrested.forEach((ab, i) => {
    const bb = el('div', { class: state.sel === ab ? 'branch selected' : 'branch' });
    ab._row = bb;
    bb.appendChild(branchHead(ab, () => { state.arrested.splice(i, 1); }, true));
    renderOutputs(bb, ab, true);
    box.appendChild(bb);
  });
  return box;
}

function segmentPoints(seg, v, plot) {
  const start = seg._start, end = Math.min(start + segDur(seg) - 1, v);
  const xs = [], ys = [];
  for (let r = start; r <= end; r++) { xs.push(plot.sx(r)); ys.push(plot.sy(segPhiAt(seg, r))); }
  if (xs.length === 1) { xs.push(xs[0] + 3); ys.push(ys[0]); }
  return { xs: xs, ys: ys, start: start, end: end };
}

/* ---- Drag editing ----
   Segment end handle: horizontal drag sets the rounds, vertical drag sets
   phi (flat) or phi end (ramp). The first few pixels of movement pick the
   axis, so a horizontal drag leaves phi alone. Ramp start handle: phi
   start. Segment body: phi for a flat segment, both ends for a ramp.
   Branch curve: the branch round. Arrested branch curve: the anchor round.
   A press without movement selects. */

function drawEditLayer(plot, v) {
  const layer = svg('g', { class: 'select-layer' }, plot.svg);
  const handles = svg('g', {}, plot.svg);
  function keySelect(node, ref) {
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectNode(ref, true); } });
  }
  function addHit(d, ref, label, kind) {
    if (state.sel === ref) svg('path', { d: d, class: 'sel-glow' }, layer);
    const hit = svg('path', { d: d, class: kind ? 'hit drag' : 'hit', tabindex: 0, role: 'button', 'aria-label': label }, layer);
    svg('title', {}, hit).textContent = label;
    hit.addEventListener('pointerdown', (e) => beginDrag(e, plot, ref, kind || 'none'));
    keySelect(hit, ref);
  }
  function addHandle(x, y, ref, kind, label) {
    const h = svg('circle', { cx: x, cy: y, r: 5, class: 'handle ' + kind, tabindex: -1 }, handles);
    svg('title', {}, h).textContent = label;
    h.addEventListener('pointerdown', (e) => beginDrag(e, plot, ref, kind));
  }
  function walk(ch, upPhi) {
    let lastPhi = upPhi;
    ch.segments.forEach(seg => {
      if (seg._start > v) return;
      const pts = segmentPoints(seg, v, plot);
      const lbl = seg.type === 'flat'
        ? `Flat segment: phi ${seg.phi}, eps ${seg.eps}, rounds ${pts.start}-${pts.end}. Drag to change phi.`
        : `Ramp segment: phi ${seg.phiStart} to ${seg.phiEnd}, eps ${seg.eps}, rounds ${pts.start}-${pts.end}. Drag to shift the ramp.`;
      addHit(pathD(pts.xs, pts.ys), seg, lbl, 'body');
      if (state.sel === seg) {
        addHandle(plot.sx(pts.end), plot.sy(segPhiAt(seg, pts.end)), seg, 'end', 'Drag sideways to change the rounds, up or down to change phi');
        if (seg.type === 'ramp' && !(seg.linked && seg._hasUp)) addHandle(plot.sx(pts.start), plot.sy(seg.phiStart), seg, 'start', 'Drag up or down to change phi start');
      }
      lastPhi = segEndPhi(seg);
    });
    if (ch.branch) {
      const b = ch.branch;
      if (b._round <= v) {
        let d = '';
        b.outputs.forEach((out, k) => {
          const first = out.chain.segments[0];
          const toPhi = first ? (first.type === 'flat' ? first.phi : first.phiStart) : lastPhi;
          const fp = sigmoidPoints(lastPhi, k === 0 ? lastPhi : toPhi, b._round, plot, 30);
          d += pathD(fp.xs, fp.ys);
        });
        addHit(d, b, `Branch at round ${b._round}, ${MODE_NAME[b.mode]}, ${b.outputs.length} outputs. Drag sideways to change the round.`, b._parentSeg ? 'branch' : null);
      }
      b.outputs.forEach(out => walk(out.chain, lastPhi));
    }
  }
  walk(state.tree, null);
  // Arrested pool line and its branches
  const ay = plot.sy(ARRESTED_Y);
  addHit(`M${plot.sx(1)} ${ay}L${plot.sx(v)} ${ay}`, ARRESTED, 'Arrested pool: select to add a branch from arrested cells', null);
  state.arrested.forEach(ab => {
    if (ab._round > v) return;
    let d = '';
    ab.outputs.forEach(out => {
      const first = out.chain.segments[0];
      const fp = sigmoidPoints(ARRESTED_Y, first ? (first.type === 'flat' ? first.phi : first.phiStart) : 0.75, ab._round, plot, 30);
      d += pathD(fp.xs, fp.ys);
    });
    addHit(d, ab, `Branch from the arrested pool at round ${ab._round}, ${MODE_NAME[ab.mode]}. Drag sideways to change the anchor round.`, 'anchor');
    ab.outputs.forEach(out => walk(out.chain, null));
  });
  if (state.drag && state.drag.text) {
    const t = svg('text', { x: plot.m.l + plot.iw - 6, y: plot.m.t + 14, 'text-anchor': 'end', class: 'drag-readout' }, plot.svg);
    t.textContent = state.drag.text;
  }
}

function renderBuilderPreview() {
  const u = readUniversal();
  const cell = compileTree(state.tree, state.arrested, u);
  const host = $('#preview'); host.innerHTML = '';
  const plot = drawTrajectory(host, cell, { width: onPhone() ? 310 : 560, height: 260, showArrested: true, tooltips: false, xMax: state.drag && state.drag.xMax });
  state.previewPlot = plot;
  drawEditLayer(plot, u.v);
  const notes = [];
  for (const p of cell._layout.paths) {
    if (p.end < u.v) notes.push(`A path ends at round ${p.end}; its phi holds at the last value through round ${u.v}, with eps = 0.`);
  }
  for (const b of cell._layout.branches) {
    const s = b.outputs.reduce((a, o) => a + (+o.p), 0);
    if (!b._arrested && Math.abs(s - 1) > 1e-6) notes.push(`Branch at round ${b._round}: output probabilities sum to ${s.toFixed(2)}.`);
    if (b._arrested && s > 1 + 1e-6) notes.push(`Arrested-pool branch at round ${b._round}: output probabilities sum to ${s.toFixed(2)}, above 1.`);
    if (b._round > u.v) notes.push(`A branch at round ${b._round} falls after the last round and never fires.`);
  }
  $('#builder-notes').textContent = [...new Set(notes)].join(' ');
}

export { numInput, field, renderBuilder, renderChain, renderSegment, branchHead, renderOutputs, renderBranch, renderArrested, segmentPoints, drawEditLayer, renderBuilderPreview };
