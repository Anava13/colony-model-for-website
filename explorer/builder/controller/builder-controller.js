/* Explorer builder controller: responds to edits, selection, and drags
   on the trajectory preview. */

import { renderBuilder, renderBuilderPreview } from '../view/builder-view.js';
import { readUniversal } from '../../settings/controller/settings-controller.js';
import { state } from '../../state/model/state.js';
import { segDur, clampDurations } from '../../trajectory/model/tree.js';
import { clamp } from '../../../shared/model/format.js';
import { $ } from '../../../shared/view/dom.js';

function setBranchRound(b, round) {
  // The segment before the branch absorbs the
  // change, then downstream durations are clamped to the total rounds.
  const ps = b._parentSeg; if (!ps) return;
  const v = readUniversal().v;
  ps.dur = clamp(Math.round(round), ps._start + 1, v) - ps._start;
}

function edited() {
  state.presetId = 'custom';
  clampDurations(state.tree, state.arrested, readUniversal().v);
  renderBuilder();
}

/* Selection: each segment line, branch curve, and the arrested pool line
   on the preview selects its controls in the editor, and selecting a
   control highlights its line. */

function selectNode(ref, fromPlot) {
  if (state.sel === ref) { if (fromPlot && ref && ref._row) ref._row.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
  state.sel = ref;
  document.querySelectorAll('#tree .selected').forEach(n => n.classList.remove('selected'));
  if (ref && ref._row) ref._row.classList.add('selected');
  renderBuilderPreview();
  if (fromPlot && ref && ref._row) ref._row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function svgPoint(plot, e) {
  const pt = plot.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const q = pt.matrixTransform(plot.svg.getScreenCTM().inverse());
  return { x: q.x, y: q.y };
}

function allSegments() {
  const out = [];
  const walk = (ch) => { ch.segments.forEach(s => out.push(s)); if (ch.branch) ch.branch.outputs.forEach(o => walk(o.chain)); };
  walk(state.tree); state.arrested.forEach(ab => ab.outputs.forEach(o => walk(o.chain)));
  return out;
}

function beginDrag(e, plot, ref, kind) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const v = readUniversal().v;
  const segs = allSegments();
  const saved = new Map(segs.map(s => [s, { dur: s.dur, phi: s.phi, phiStart: s.phiStart, phiEnd: s.phiEnd }]));
  const savedAnchor = ref.anchor;
  // The end of a leaf segment is the end of the trajectory: dragging it sets
  // the total division rounds, and every leaf that ended on the old last
  // round follows. Shortening a leaf alone would change nothing, since a
  // pool holds its last phi through the final round.
  const isLeaf = (s) => s._chain && !s._chain.branch && s._index === s._chain.segments.length - 1;
  const leavesAtEnd = segs.filter(s => isLeaf(s) && s._start + segDur(s) - 1 === v);
  const p0 = svgPoint(plot, e);
  const r0 = plot.ix(p0.x), y0 = plot.iy(p0.y);
  let moved = false, axis = null;
  const restore = () => { segs.forEach(s => Object.assign(s, saved.get(s))); if (savedAnchor !== undefined) ref.anchor = savedAnchor; $('#u-v').value = v; };
  const onMove = (ev) => {
    const p = svgPoint(state.previewPlot || plot, ev);
    const dxPx = Math.abs(p.x - p0.x), dyPx = Math.abs(p.y - p0.y);
    if (!moved && Math.max(dxPx, dyPx) < 3) return;
    if (!moved) {
      // Widen the round axis for the drag, so the trajectory can grow past
      // the current last round and the axis holds still under the pointer.
      moved = true; state.sel = ref;
      state.drag = { text: '', xMax: Math.min(200, Math.max(v + 10, Math.round(v * 1.5))) };
      renderBuilderPreview();
    }
    if (kind === 'end' && !axis) { if (Math.max(dxPx, dyPx) < 6) return; axis = dxPx >= dyPx ? 'x' : 'y'; }
    const P = state.previewPlot || plot;
    const r = P.ix(p.x), y = clamp(+P.iy(p.y).toFixed(2), 0, 1), dy = P.iy(p.y) - y0;
    restore();
    let readout = '';
    let vNow = v;
    if (kind === 'end' && axis === 'x' && isLeaf(ref)) {
      vNow = clamp(Math.round(r), Math.max(5, ref._start), 200);
      $('#u-v').value = vNow;
      leavesAtEnd.concat([ref]).forEach(s => { s.dur = Math.max(1, vNow - s._start + 1); });
      readout = `total rounds ${vNow}`;
    } else if (kind === 'end' && axis === 'x') {
      ref.dur = clamp(Math.round(r) - ref._start + 1, 1, v - ref._start + 1);
      readout = `rounds ${ref._start}–${ref._start + ref.dur - 1} (${ref.dur})`;
    } else if (kind === 'end') {
      if (ref.type === 'flat') ref.phi = ref.phiStart = ref.phiEnd = y; else ref.phiEnd = y;
      readout = `phi ${y.toFixed(2)}`;
    } else if (kind === 'start') {
      ref.phiStart = y; readout = `phi start ${y.toFixed(2)}`;
    } else if (kind === 'body') {
      if (ref.type === 'flat') { const s0 = saved.get(ref); ref.phi = ref.phiStart = ref.phiEnd = clamp(+(s0.phi + dy).toFixed(2), 0, 1); readout = `phi ${ref.phi.toFixed(2)}`; }
      else {
        const s0 = saved.get(ref), shift = clamp(dy, -Math.min(s0.phiStart, s0.phiEnd), 1 - Math.max(s0.phiStart, s0.phiEnd));
        if (!(ref.linked && ref._hasUp)) ref.phiStart = +(s0.phiStart + shift).toFixed(2);
        ref.phiEnd = +(s0.phiEnd + shift).toFixed(2);
        readout = `phi ${ref.phiStart.toFixed(2)} to ${ref.phiEnd.toFixed(2)}`;
      }
    } else if (kind === 'branch') {
      setBranchRound(ref, Math.round(r)); readout = `branch round ${ref._parentSeg._start + ref._parentSeg.dur}`;
    } else if (kind === 'anchor') {
      ref.anchor = clamp(Math.round(r), 1, v); readout = `anchor round ${ref.anchor}`;
    }
    clampDurations(state.tree, state.arrested, vNow);
    state.drag = { text: readout, xMax: Math.max(state.drag.xMax, vNow) };
    renderBuilderPreview();
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    state.drag = null;
    if (moved) { state.presetId = 'custom'; renderBuilder(); }
    else selectNode(ref, true);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

export { setBranchRound, edited, selectNode, svgPoint, allSegments, beginDrag };
