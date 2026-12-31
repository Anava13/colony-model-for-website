/* Compare controller: loads the data, keeps the choices, and passes them to the pictures and the text. */

import { loadSceneFile } from '../../../animation/model/scene-file.js';
import { PAIRS, UNCLAIMED, loadFates, loadResidues, listGroups, chooseFirst, countOutcomes, colorPieces, captionPanels,
  describeGroup, compareNoise } from '../model/fates.js';
import { createCompareStage } from '../view/compare-stage.js';
import { buildCompare, showPair, showNames, showAccount, showGroups, markGroup, showNoise, showZoom,
  showCompareMessage } from '../view/compare-view.js';

const DATA = name => new URL(`../../../data/${name}`, import.meta.url);
const PITCH = 0.32;

async function startCompare(root, sceneFile) {
  // CONTROLLER: Build the view, load the data, then follow the reader
  const state = { pair: PAIRS[0], outcome: 'joined', chosen: 0, groups: [], onRing: false, off: new Set(), yaw: 0, pitch: PITCH };
  let stage = null, fates = null;
  const page = buildCompare(root, PAIRS, {
    onPair: id => choosePair(PAIRS.find(pair => pair.id === id)),
    onZoom: onRing => { state.onRing = onRing; refresh(); }
  });
  try {
    const [scene, partners, pockets, residues, groups] = await Promise.all([
      sceneFile, loadSceneFile(DATA('partners.bin.gz')), loadSceneFile(DATA('states/pockets.bin.gz')),
      loadResidues(DATA('states/residues.bin.gz')), loadFates(DATA('states/fates.json'))]);
    fates = groups;
    stage = createCompareStage(page.canvas, { scene, partners, pockets, residues }, UNCLAIMED);
  } catch (error) {
    showCompareMessage(page, `The comparison could not start. ${error.message}`);
    return;
  }
  showCompareMessage(page, '');
  showNoise(page, compareNoise(fates));
  new ResizeObserver(fitStage).observe(page.canvas);
  choosePair(PAIRS[0]);
  watchPointer();

  // === SUB-CONTROLLERS ===

  function choosePair(pair) {
    // SUB-CONTROLLER: Compare two structures, keeping the outcome where this pair has it
    if (!fates) return;
    state.pair = pair;
    if (!listGroups(fates, pair, state.outcome).length) state.outcome = 'joined';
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
    const group = state.groups[index], pieces = colorPieces(group);
    state.off.clear();
    markGroup(page, index);
    showAccount(page, state.pair, group, describeGroup(fates, state.pair, group));
    stage.show(state.pair.entries, group, pieces);
    Object.assign(state, { yaw: stage.faceOn(), pitch: PITCH });
    refresh();
  }

  function refresh() {
    // SUB-CONTROLLER: Draw both panels, then size the scale bar to match
    if (!stage) return;
    const group = state.groups[state.chosen];
    showNames(page, captionPanels(state.pair, group, colorPieces(group), state.onRing), state.off, togglePart);
    showZoom(page, state.onRing, stage.draw(state));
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
    // SUB-CONTROLLER: Drag or arrow keys turn both panels
    let from = null;
    page.canvas.addEventListener('pointerdown', event => {
      from = { x: event.clientX, y: event.clientY };
      page.canvas.setPointerCapture(event.pointerId);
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
