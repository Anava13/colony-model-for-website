/* Lesson controller: runs the nine steps.

   It keeps the reader's place and the value of every control, asks the
   lesson model for the plates a step needs, and asks the lesson views to
   draw them. Moving to a step draws the whole step. Moving a control
   redraws only the figure and the readout: rebuilding a slider while the
   reader drags it would drop the drag.

   Step views (set in steps.js):
     colony  one colony grown at the chosen phi over all 40 rounds, with
             the colonies grown before it at that phi
     radius  colony radius against cell number, with a movable point
     plates  one or more model plates that follow the controls
     match   a target plate with a candidate history drawn over it */

import { STEPS } from '../model/steps.js';
import { getRun } from '../model/lesson-runs.js';
import { growColony, radiusOf, ROUNDS, TREE_ROUNDS, THRESHOLD_UM, PACKING } from '../model/colony-growth.js';
import { fmtInt } from '../model/numbers.js';
import { binComposition } from '../../explorer/api.js';
import { samplePlate } from '../../shared/model/plate-photo.js';
import { drawDish } from '../../shared/view/dish-view.js';
import { renderStepBar, renderHeading, renderStage, renderPlate, renderLegend, renderControls,
         renderTry, renderReadout, renderNav } from '../view/frame-view.js';
import { drawLineageMap, drawThicknessKey, drawColonyGrowth, drawRadiusCurve, drawFounderBar, fixedEdges, drawTrajectory } from '../view/figures-view.js';
import { el } from '../../shared/view/dom.js';

const BASELINE = 'rgb(77,115,191)', BRANCH = 'rgb(191,140,26)', TARGET = '#c9cfd9';
const HUMP_KEY = { dash: true, label: 'Humps the model counts' };
// Every histogram in the lesson shares this vertical axis, so bar heights
// compare across plates and steps. 300 colonies holds every bar except the
// spikes that form with no variation at high phi (steps 3 and 4, phi 0.85
// and above) and step 8's branch to 0.95 in 80% of colonies. Those bars are
// cut at the top and labeled with their counts.
const LESSON_Y_MAX = 300;
const MAX_COLONIES = 30;   // colonies kept for each phi on step 1
const roughly = (x) => { const m = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / m) * m; };

const progress = {
  current: 0,
  visited: new Set([0]),
  values: STEPS.map(st => Object.fromEntries((st.controls || []).map(c => [c.id, c.initial]))),
  colonies: new Map(),  // step 1: phi -> the colonies grown at that phi
  dishes: new Map(),    // step 9: target letter -> its sampled dish
  revealOpen: false     // step 9: whether the target's history is shown
};

let root = null, handlers = null, stage = null, frame = 0;

function startLesson(rootElement, h) {
  // h: { openExplorer(presetId), scrollToTop(element) } from the page shell.
  root = rootElement; handlers = h;
  renderStep(false);
}

function goTo(i) {
  progress.current = Math.max(0, Math.min(STEPS.length - 1, i));
  progress.visited.add(progress.current);
  renderStep(true);
}

function renderStep(moved) {
  const i = progress.current, step = STEPS[i];
  root.innerHTML = '';
  renderStepBar(root, STEPS, i, progress.visited, goTo);
  const heading = renderHeading(root, step);
  if (step.example) drawExample(root.querySelector('.step-text'), step.example);
  stage = renderStage(root);
  drawControls();
  renderNav(root, {
    first: i === 0, last: i === STEPS.length - 1,
    onBack: () => goTo(i - 1), onNext: () => goTo(i + 1),
    onSkip: () => handlers.openExplorer(step.explore), onOpen: () => handlers.openExplorer(step.explore)
  });
  drawStage();
  if (moved) { handlers.scrollToTop(root); heading.focus({ preventScroll: true }); }
}

function drawExample(container, ex) {
  // A fixed example plate under the step's text. It never changes with the
  // step's controls; it only gives "colony size" a picture.
  const run = getRun(ex.run);
  const plate = samplePlate(run.radii, run.nSimulated || 1000, ex.seed, ex.plated);
  const box = el('figure', { class: 'figure-box example-photo' });
  box.appendChild(el('p', { class: 'plate-label', text: ex.title }));
  drawDish(box, plate, { size: 250, zoomMm: 8, measure: ex.measure, label: ex.title });
  box.appendChild(el('figcaption', { class: 'plate-settings', text: ex.caption }));
  container.appendChild(box);
}

function drawControls() {
  const step = STEPS[progress.current], v = progress.values[progress.current];
  renderControls(stage.controls, step.controls || [], v, onControl);
  renderTry(stage.controls, step.try);
}

function onControl(id, value, redrawControls) {
  const i = progress.current;
  progress.values[i][id] = value;
  if (redrawControls) drawControls();
  // Coalesce rapid slider moves into one redraw per animation frame.
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(drawStage);
}

function drawStage() {
  const step = STEPS[progress.current], v = progress.values[progress.current];
  stage.figure.innerHTML = '';
  VIEWS[step.view](step, v);
}

/* ---------------- Views ---------------- */

function binsInRange(radii, shares, edges) {
  // Bins for the colonies inside the step's radius axis, plus how many fall
  // above or below it. binComposition would pile those into the end bins,
  // which would draw them at a size they don't have.
  const lo = Math.exp(edges[0]), hi = Math.exp(edges[edges.length - 1]);
  const keep = radii.map(r => r >= lo && r <= hi);
  return {
    bins: binComposition(radii.filter((r, i) => keep[i]), shares.filter((x, i) => keep[i]), edges),
    above: radii.filter(r => r > hi).length, below: radii.filter(r => r < lo).length
  };
}

function histOptions(run, edges, o) {
  // Drawing options for one plate's histogram.
  const multi = run.shares.length && run.shares[0].length > 1;
  const inRange = binsInRange(run.radii, run.shares, edges);
  return {
    bins: inRange.bins, above: inRange.above, below: inRange.below, edges: edges,
    colored: o.colored === false ? false : multi, color: o.color || BASELINE,
    peaks: o.showPeaks === false ? [] : run.peaks, reference: o.reference || null, overlay: o.overlay || null, yMax: LESSON_Y_MAX
  };
}

function cellCount(n) {
  // Cell counts in words past a million, so the readout stays short.
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + ' billion';
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + ' million';
  return fmtInt(n);
}

const VIEWS = {
  colony(step, v) {
    // One colony at the chosen phi. "Grow another colony" adds a new colony
    // at that phi; the earlier ones stay as gray lines on the growth chart.
    // Each phi keeps its own colonies, so returning to a phi shows them again.
    if (!progress.colonies.has(v.phi)) progress.colonies.set(v.phi, [growColony(v.phi)]);
    const list = progress.colonies.get(v.phi), c = list[list.length - 1], k = list.length;
    const phi = v.phi.toFixed(2), thresholdCells = Math.pow(THRESHOLD_UM, 3) * 2 * Math.PI * PACKING / 3;
    const grow = () => {
      list.push(growColony(v.phi));
      if (list.length > MAX_COLONIES) list.shift();
      drawStage();
    };

    const box = el('div', { class: 'figure-box' });
    box.appendChild(el('div', { class: 'colony-head' }, [
      el('p', { class: 'plate-label', text: `Colony ${k} grown at φ ${phi}` }),
      el('button', { type: 'button', class: 'primary', text: `Grow another colony at φ ${phi}`, onclick: grow })]));
    box.appendChild(el('p', { class: 'plate-settings', text: `Model settings: φ ${phi} in every round, one founder, ${ROUNDS} rounds, no variation.` }));
    drawLineageMap(box, c, { treeRounds: TREE_ROUNDS, rounds: ROUNDS, label: `Lineage map of colony ${k} at φ ${phi}` });
    renderLegend(box, [{ color: BASELINE, label: 'Dividing cell, or lineage still dividing' },
      { color: '#fff; border: 1.5px solid #55607a', label: 'Stopped cell' },
      { color: '#b5bcc7', label: 'Lineage whose cells have all stopped' }]);
    const key = el('div', { class: 'thickness-key' }, [el('span', { text: 'Band thickness: cells in the lineage (log scale)' })]);
    drawThicknessKey(key, TREE_ROUNDS);
    box.appendChild(key);
    stage.figure.appendChild(box);

    const growth = el('div', { class: 'figure-box' });
    growth.appendChild(el('p', { class: 'plate-label', text: `Total cells in each colony grown at φ ${phi}` }));
    growth.appendChild(el('p', { class: 'plate-settings', text: k > 1 ? `Blue: colony ${k}. Gray: the ${k - 1} grown before it at this φ.` : 'Blue: this colony. Grow more to compare them.' }));
    drawColonyGrowth(growth, { current: c, previous: list.slice(0, -1), rounds: ROUNDS, thresholdCells: thresholdCells,
      thresholdCellsLabel: fmtInt(roughly(thresholdCells)), thresholdUm: THRESHOLD_UM, label: `Total cells against round for colonies at φ ${phi}` });
    stage.figure.appendChild(growth);

    const counted = list.filter(x => x.counted).length;
    const fate = c.counted
      ? `It reaches the resolvable size range, so a photo would count it.`
      : c.stopRound >= 0
        ? `Every lineage stopped by round ${c.stopRound}. The colony stays below ${THRESHOLD_UM} µm, so a photo would miss it.`
        : `It is still growing at round ${ROUNDS} but stays below ${THRESHOLD_UM} µm, so a photo would miss it.`;
    renderReadout(stage.readout, [
      `Colony ${k}: ${cellCount(c.final)} ${c.final === 1 ? "cell" : "cells"} after ${ROUNDS} rounds, a radius of ${c.radius < 10 ? c.radius.toFixed(1) : fmtInt(c.radius)} µm. ${fate}`,
      `Of the ${k} ${k === 1 ? 'colony' : 'colonies'} grown at φ ${phi}, ${counted} reached the resolvable size range.`,
      'Each band follows one cell still dividing at round 4, together with all its descendants. A band widens while its cells keep dividing. It turns gray once every cell in it has stopped.'
    ]);
  },

  radius(step, v) {
    const radiusOf = (n) => Math.cbrt(3 * n / (2 * Math.PI * v.packing));
    const atThreshold = Math.pow(step.threshold, 3) * 2 * Math.PI * v.packing / 3;
    const box = el('div', { class: 'figure-box' });
    box.appendChild(el('p', { class: 'plate-settings', text: `Model settings: half-sphere colonies, ι = ${v.packing} cells per µm³, detection threshold ${step.threshold} µm.` }));
    const r = radiusOf(v.cells);
    drawRadiusCurve(box, { radiusOf: radiusOf, threshold: step.threshold, marks: [
      { cells: atThreshold, label: `About ${fmtInt(roughly(atThreshold))} cells: the threshold`, below: true },
      { cells: v.cells, label: `${v.cells >= 1e6 ? (v.cells / 1e6).toLocaleString('en-US') + ' million' : fmtInt(v.cells)} cells: ${r < 10 ? r.toFixed(1) : fmtInt(r)} µm`, current: true, below: v.cells < 1000, anchor: v.cells < 1000 ? 'start' : 'end' }
    ] });
    stage.figure.appendChild(box);
    renderReadout(stage.readout, step.readout(v));
  },

  plates(step, v) {
    const specs = step.plates(v), runs = specs.map(p => getRun(p.run));
    const edges = fixedEdges(step.range[0], step.range[1], 44);
    let multi = false;
    specs.forEach((p, k) => {
      const run = runs[k];
      if (run.shares.length && run.shares[0].length > 1) multi = true;
      renderPlate(stage.figure, { label: p.label, settings: p.settings, traj: run.traj, hist: histOptions(run, edges, {}) });
      if (p.founderBar) {
        const box = el('div', { class: 'figure-box' });
        box.appendChild(el('p', { class: 'plate-label', text: 'What became of the 1,000 founders' }));
        const fates = [
          { v: run.n, fill: BASELINE, label: `${fmtInt(run.n)} counted: reached the threshold` },
          { v: run.nStopped, fill: '#b5bcc7', label: `${fmtInt(run.nStopped)} stopped: every lineage stopped below the threshold` },
          { v: run.nSmall, fill: '#e3a23b', label: `${fmtInt(run.nSmall)} too small: still dividing at round 40, but below the threshold` }];
        drawFounderBar(box, { total: 1000, parts: fates, label: fates.map(f => f.label).join('. ') });
        renderLegend(box, fates.map(f => ({ color: f.fill, label: f.label })));
        stage.figure.appendChild(box);
      }
    });
    renderLegend(stage.figure, multi ? [{ color: BASELINE, label: 'Baseline or first class' }, { color: BRANCH, label: 'Branch lineage or second class' }, HUMP_KEY] : [HUMP_KEY]);
    renderReadout(stage.readout, step.readout(v, runs));
  },

  match(step, v) {
    const target = step.targets[v.target], t = getRun(target.run);
    const cand = step.candidate(v), c = getRun(cand.run);
    const edges = fixedEdges(step.range[0], step.range[1], 44);

    // The target as a dish: what a photo of it might look like, before
    // QuantaColony measures it. Each target keeps one layout (seeded by its
    // letter), so switching back shows the same dish.
    if (!progress.dishes.has(v.target)) progress.dishes.set(v.target, samplePlate(t.radii, t.nSimulated || 1000, v.target.charCodeAt(0)));
    const dish = progress.dishes.get(v.target);
    const dishBox = el('div', { class: 'figure-box' });
    dishBox.appendChild(el('p', { class: 'plate-label', text: `Plate ${v.target} as a photo might show it` }));
    dishBox.appendChild(el('p', { class: 'plate-settings', text: `The ${fmtInt(dish.colonies.length)} colonies that ${dish.foundersPlated} plated founders would make, each drawn at its model radius. QuantaColony measures every colony on a photo like this; the gray bars below count the radii of all ${fmtInt(t.n)} colonies from the model's 1,000 founders.` }));
    drawDish(dishBox, dish, { size: 320, zoomMm: 16, label: `Simulated photo of Plate ${v.target}` });
    stage.figure.appendChild(dishBox);

    const overlay = binsInRange(c.radii, c.radii.map(() => [1]), edges).bins;
    renderPlate(stage.figure, {
      label: `Plate ${v.target} (gray bars) with your candidate (outline)`, settings: `Candidate: ${cand.label}, 40 rounds, colonies counted at 50 µm or larger. The trajectory on the left is the candidate's.`,
      traj: c.traj, hist: histOptions(t, edges, { colored: false, color: TARGET, showPeaks: false, reference: step.reference, overlay: overlay })
    });
    renderLegend(stage.figure, [{ color: TARGET, label: `Plate ${v.target}` }, { outline: true, label: 'Your candidate' }]);
    // The target's history: its settings in words and its phi trajectory,
    // drawn like the candidate's so the two can be compared. The reveal
    // stays open across redraws, since moving a control rebuilds the figure.
    const trajBox = el('div', { class: 'reveal-traj' });
    drawTrajectory(trajBox, t.traj);
    // A target with two lineages names each line; the colors match the
    // legend under the plates on earlier steps.
    if (target.key) renderLegend(trajBox, [{ color: BASELINE, label: target.key[0] }, { color: BRANCH, label: target.key[1] }]);
    const reveal = el('details', { class: 'reveal' }, [
      el('summary', { text: `Show the history that made Plate ${v.target}` }),
      el('p', { text: `Plate ${v.target} came from ${target.history}.` }),
      el('p', { class: 'plate-label', text: `Plate ${v.target}'s φ trajectory` }),
      trajBox,
      el('p', { text: 'This target is a model plate, so its history is known. A real plate has no history to reveal, so a candidate that resembles it stays one possible reading.' })]);
    if (progress.revealOpen) reveal.open = true;
    reveal.addEventListener('toggle', () => { progress.revealOpen = reveal.open; });
    stage.figure.appendChild(reveal);
    renderReadout(stage.readout, step.readout(t, { label: cand.label, result: c }));
  }
};

export { startLesson };
