/* Compare controller: loads the data, keeps the choices, and passes them to the pictures and the text. */

import { watchPinch, keepInSight } from '../../../../shared/view/touch.js';
import { loadSceneFile } from '../../../animation/model/scene-file.js';
import { PAIRS, UNCLAIMED, loadFates, loadResidues, listGroups, findOutcome, findGroup, chooseFirst, countOutcomes, colorPieces, captionPanels,
  describeGroup, describeThree, compareNoise } from '../model/fates.js';
import { headOf } from '../../model/palette.js';
import { LESSON } from '../model/lesson.js';
import { createCompareStage } from '../view/compare-stage.js';
import { buildCompare, showLesson, showPair, showHeads, showNames, showAccount, showGroups, markGroup, showNoise, showZoom,
  showCompareMessage } from '../view/compare-view.js';

const DATA = name => new URL(`../../../data/${name}`, import.meta.url);
const PITCH = 0.32;

async function startCompare(root, sceneFile, { onTool }) {
  // CONTROLLER: Build the view, load the data, then follow the reader
  //             onTool runs when the reader asks to see what a guided step shows in the Explorer
  const FREE = LESSON.length - 1;                  // the entry of the lesson where the Explorer starts
  const kept = { step: 0, tool: null };            // where the reader left the lesson and the Explorer
  const state = { pair: PAIRS[0], outcome: 'same', step: 0, chosen: 0, groups: [], onRing: false, off: new Set(), yaw: 0, pitch: PITCH, zoom: 1 };
  let stage = null, fates = null, noise = null;
  const page = buildCompare(root, LESSON, PAIRS, {
    onStep: goToStep,
    onBack: () => goToStep(state.step - 1),
    onNext: () => goToStep(state.step + 1),
    onPair: id => choosePair(PAIRS.find(pair => pair.id === id)),
    onTool: () => onTool(),
    onReset: () => { state.zoom = 1; refresh(); },
    onZoom: onRing => { state.onRing = onRing; refresh(); }
  });
  try {
    const [scene, partners, pockets, residues, groups] = await Promise.all([
      sceneFile, loadSceneFile(DATA('partners.bin.gz')), loadSceneFile(DATA('states/pockets.bin.gz')),
      loadResidues(DATA('states/residues.bin.gz')), loadFates(DATA('states/fates.json'))]);
    fates = groups;
    noise = compareNoise(fates);
    stage = createCompareStage(page.canvas, { scene, partners, residues,
      pockets: { ...pockets, parts: pockets.parts.filter(part => PAIRS[0].entries.includes(part.entry)) } }, UNCLAIMED);
    await stage.prepare();
  } catch (error) {
    showCompareMessage(page, `The comparison could not start. ${error.message}`);
    return;
  }
  showCompareMessage(page, '');
  new ResizeObserver(fitStage).observe(page.canvas);
  goToStep(0);
  watchPointer();
  keepInSight(root, page.canvas, 'mcm-resin-cast:scroll', button => Boolean(button.closest('.steps, .panel-names, .to-tool')));
  page.canvas.addEventListener('webglcontextrestored', refresh);   // a phone drops the picture while the browser is in the background
  root.dataset.mode = 'lesson';
  return { showPocket, enterTool, leaveTool };

  // === SUB-CONTROLLERS ===

  function goToStep(index) {
    // SUB-CONTROLLER: Show one guided step at the pocket it describes; the last step opens every choice
    if (!fates) return;
    const step = LESSON[index];
    state.step = index;
    showLesson(page, step, step.text(noise), index, LESSON.length - 1);
    state.outcome = step.outcome;
    choosePair(PAIRS.find(pair => pair.id === step.pair));
    if (step.pocket) chooseGroup(state.groups.findIndex(group => group.pockets.flat().includes(step.pocket)));
  }

  function enterTool(carry) {
    // SUB-CONTROLLER: Free choice of everything. carry keeps what the lesson has on show;
    //                 without it the reader finds the Explorer as they left it
    root.dataset.mode = 'tool';
    if (state.step !== FREE) kept.step = state.step;
    if (!carry && !kept.tool) { goToStep(FREE); return; }
    state.step = FREE;
    showLesson(page, LESSON[FREE], '', FREE, FREE);
    if (carry) return;
    Object.assign(state, { outcome: kept.tool.outcome, onRing: kept.tool.onRing });
    choosePair(kept.tool.pair);
    chooseGroup(kept.tool.chosen);
  }

  function leaveTool() {
    // SUB-CONTROLLER: Back to the guided step the reader left
    if (state.step !== FREE) return;
    const { pair, outcome, chosen, onRing } = state;
    kept.tool = { pair, outcome, chosen, onRing };
    root.dataset.mode = 'lesson';
    state.onRing = false;
    goToStep(kept.step);
  }

  function showPocket(entry, id) {
    // SUB-CONTROLLER: Open every choice at one pocket, read in all three structures
    goToStep(FREE);
    const outcome = findOutcome(fates, state.pair, entry, id);
    if (!outcome) return;
    chooseOutcome(outcome);
    chooseGroup(findGroup(state.groups, state.pair, entry, id));
  }

  function choosePair(pair) {
    // SUB-CONTROLLER: Compare two structures, keeping the outcome where this pair has it
    if (!fates) return;
    state.pair = pair;
    showHeads(page, pair.entries.map(entry => ({ entry, title: headOf(entry) })));
    const counts = countOutcomes(fates, pair);
    if (!counts.some(({ id, count }) => id === state.outcome && count)) state.outcome = pair.entries.length === 3 ? 'odd 2' : 'joined';
    showNoise(page, noise, pair.entries.length === 3);
    chooseOutcome(state.outcome);
  }

  function chooseOutcome(outcome) {
    // SUB-CONTROLLER: List the groups with one outcome and open the first to read
    state.outcome = outcome;
    state.groups = listGroups(fates, state.pair, outcome);
    showPair(page, PAIRS, state.pair, countOutcomes(fates, state.pair), outcome, chooseOutcome);
    const first = chooseFirst(state.groups);
    showGroups(page, state.groups, first, chooseGroup);
    chooseGroup(first);
  }

  function chooseGroup(index) {
    // SUB-CONTROLLER: Bring the pictures and the text to one group, turned to face the reader
    state.chosen = index;
    const group = state.groups[index];
    state.off.clear();
    markGroup(page, index);
    showAccount(page, state.pair, group, (group.outcome ? describeThree : describeGroup)(fates, state.pair, group));
    stage.show(state.pair.entries, group, colorPieces(group));
    Object.assign(state, { yaw: stage.faceOn(), pitch: PITCH, zoom: 1 });
    refresh();
  }

  function refresh() {
    // SUB-CONTROLLER: Draw every panel, then size the scale bar to match
    if (!stage) return;
    const group = state.groups[state.chosen];
    const captions = captionPanels(state.pair, group, colorPieces(group), state.onRing);
    showNames(page, captions, state.off, togglePart);
    showZoom(page, state.onRing, stage.draw({ ...state, stacked: matchMedia('(max-width: 560px)').matches }), state.zoom);
  }

  function togglePart(id) {
    // SUB-CONTROLLER: Switch one element off or back on from its caption
    if (!state.off.delete(id)) state.off.add(id);
    refresh();
  }

  function fitStage() {
    // SUB-CONTROLLER: Match the drawing size to the canvas
    const { clientWidth, clientHeight } = page.canvas;
    if (!clientWidth || !clientHeight) return;
    stage.resize(clientWidth, clientHeight, Math.min(window.devicePixelRatio || 1, 2));
    refresh();
  }

  function watchPointer() {
    // SUB-CONTROLLER: Drag or arrow keys turn every panel
    let from = null;
    page.canvas.addEventListener('pointerdown', event => {
      from = { x: event.clientX, y: event.clientY };
      page.canvas.setPointerCapture(event.pointerId);
    });
    watchPinch(page.canvas, {
      onStart: () => { from = null; },
      onPinch: (x, y, spread) => { state.zoom = Math.max(1, Math.min(4, state.zoom * spread)); turnBy(x * 0.008, y * 0.006); },
      onEnd: () => {}
    });
    page.canvas.addEventListener('pointermove', event => {
      if (!from) return;
      turnBy((event.clientX - from.x) * 0.008, (event.clientY - from.y) * 0.006);
      from = { x: event.clientX, y: event.clientY };
    });
    ['pointerup', 'pointercancel'].forEach(type => page.canvas.addEventListener(type, () => { from = null; }));
    page.canvas.addEventListener('keydown', event => {
      const move = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[event.key];
      if (!move) return;
      event.preventDefault();
      turnBy(...move);
    });

    function turnBy(yaw, pitch) {
      state.yaw += yaw;
      state.pitch = Math.max(-1.4, Math.min(1.4, state.pitch + pitch));
      refresh();
    }
  }
}

export { startCompare };
